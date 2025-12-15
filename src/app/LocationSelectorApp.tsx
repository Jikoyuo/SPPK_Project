'use client'
import React, { useState, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';

import {
    Box, Typography, Button, TextField, Chip, Paper, Alert,
    List, ListItem, ListItemText, ListItemIcon, CircularProgress,
    IconButton, Divider, Tooltip, MenuItem, Container, InputAdornment
} from '@mui/material';
import {
    LocationOn, Close as CloseIcon, Delete as DeleteIcon,
    Add as AddIcon, Search as SearchIcon, CheckCircle,
    Explore, Map as MapIcon, ArrowForward, Store
} from '@mui/icons-material';

import LocationAnalysisResult, { LocationItem, AnalysisResult } from './LocationAnalysisResult';

const LeafletMapContainerDynamic = dynamic(
    () => import('./LeafletMapContainer'),
    {
        ssr: false, loading: () => (
            <Box sx={{ height: 380, display: 'flex', justifyContent: 'center', alignItems: 'center', bgcolor: '#f0f0f0', borderRadius: 2 }}>
                <CircularProgress />
                <Typography sx={{ ml: 2 }}>Memuat Peta...</Typography>
            </Box>
        )
    }
);

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const API_URL = 'http://localhost:5000/api/recommend';
const DEFAULT_CENTER = { lat: -7.7956, lng: 110.3695 };
const DEFAULT_ZOOM = 13;
const SHOP_TYPES = [
    { value: 'restaurant', label: 'Restoran/Kafe' },
    { value: 'minimarket', label: 'Minimarket/Toko' },
    { value: 'workshop', label: 'Bengkel' },
    { value: 'pharmacy', label: 'Apotek' },
    { value: 'electronics', label: 'Toko Elektronik' },
];

interface FinalResultItem {
    id: string;
    Business_Type: string;
    Final_Vi: number;
    Scores: { Geo: number; Sentiment: number; Price_Value: number; };
    Data_Lapangan: { competitor_dist: number; support_count: number; radius_km: number; };
    Analisa_AI: string[];
    Ranking: number;
}


const LocationSelectorApp: React.FC<{ onAnalyze: (locations: LocationItem[]) => void }> = ({ onAnalyze }) => {
    const [selectedLocations, setSelectedLocations] = useState<LocationItem[]>([]);
    const [nextId, setNextId] = useState<number>(1);
    const [error, setError] = useState<string>('');
    const [mapCenter, setMapCenter] = useState(DEFAULT_CENTER);
    const [mapZoom, setMapZoom] = useState(DEFAULT_ZOOM);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<LocationItem[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [analysisInput, setAnalysisInput] = useState({
        shopType: SHOP_TYPES[0].value,
        radiusKm: 3,
    });
    const [isAnalyzing, setIsAnalyzing] = useState(false);

    const formatSewaCost = useCallback((cost: number) => {
        return `Rp ${cost.toLocaleString('id-ID')}`.replace(/,00$/, '');
    }, []);

    const addLocation = useCallback((loc: Omit<LocationItem, 'id'>) => {
        setSelectedLocations(prev => {
            if (prev.some(l => l.lat === loc.lat && l.lng === loc.lng)) {
                setError('Lokasi ini sudah ada dalam daftar.');
                return prev;
            }
            return [...prev, {
                ...loc,
                id: nextId,
                analysis: undefined,
                sewa_cost: loc.sewa_cost || 0,
                reviews: loc.reviews || [],
            }];
        });

        setError('');
        setNextId(prev => prev + 1);
        setMapCenter({ lat: loc.lat, lng: loc.lng });
        setMapZoom(16);
        searchResults.length > 0 && setSearchResults([]);
    }, [nextId, searchResults.length]);

    const handleLocationChange = useCallback((id: number | string, field: keyof LocationItem, value: any) => {
        setSelectedLocations(prev =>
            prev.map(loc => {
                if (loc.id === id) {
                    if (field === 'sewa_cost') {
                        const numericValue = parseInt(String(value).replace(/[^0-9]/g, ''), 10) || 0;
                        return { ...loc, [field]: numericValue };
                    }
                    return { ...loc, [field]: value };
                }
                return loc;
            })
        );
    }, []);

    const searchNominatim = useCallback(async () => {
        const query = searchQuery.trim();
        if (query.length < 3) {
            setError('Masukkan minimal 3 karakter untuk mencari.');
            setSearchResults([]);
            return;
        }

        setError('');
        setIsSearching(true);
        try {
            const lon_kiri = 110.15;
            const lat_bawah = -8.0;
            const lon_kanan = 110.60;
            const lat_atas = -7.7;
            const viewbox_str = `${lon_kiri},${lat_bawah},${lon_kanan},${lat_atas}`;

            const url = `${NOMINATIM_URL}/search?format=json&q=${encodeURIComponent(query)}&limit=7&countrycodes=id&viewbox=${viewbox_str}&bounded=1`;
            const response = await fetch(url);
            const data = await response.json();

            const results: LocationItem[] = data
                .filter((item: any) => item.lat && item.lon)
                .map((item: any) => ({
                    id: item.place_id,
                    name: item.display_name,
                    lat: parseFloat(item.lat),
                    lng: parseFloat(item.lon),
                    sewa_cost: 0,
                    reviews: [],
                }));

            setSearchResults(results);
            if (results.length > 0) {
                setMapCenter({ lat: results[0].lat, lng: results[0].lng });
                setMapZoom(14);
            } else {
                setError(`Tidak ditemukan hasil untuk "${query}" di area yang ditentukan.`);
            }
        } catch (e) {
            console.error("Nominatim Search Error:", e);
            setError('Gagal mencari lokasi. Cek koneksi internet Anda atau server Nominatim.');
            setSearchResults([]);
        } finally {
            setIsSearching(false);
        }

    }, [searchQuery]);

    const removeLocation = useCallback((id: number | string) => {
        setSelectedLocations(prev => prev.filter(loc => loc.id !== id));
    }, []);

    const handleRunAnalysis = useCallback(async () => {
        if (selectedLocations.length === 0) {
            alert('Pilih minimal satu lokasi di peta terlebih dahulu!');
            return;
        }

        const unpricedLocations = selectedLocations.filter(loc => loc.sewa_cost === 0);
        if (unpricedLocations.length > 0) {
            const confirmRun = window.confirm(
                `Ada ${unpricedLocations.length} lokasi dengan Harga Sewa 0. Ini dapat mempengaruhi skor. Lanjutkan analisis?`
            );
            if (!confirmRun) return;
        }


        setIsAnalyzing(true);
        setError('');

        const alternativesPayload: { [key: string]: { lat: number, lon: number, sewa_cost: number } } = {};
        selectedLocations.forEach(loc => {
            alternativesPayload[loc.id.toString()] = {
                lat: loc.lat,
                lon: loc.lng,
                sewa_cost: loc.sewa_cost,
            };
        });

        const payload = {
            business_type: analysisInput.shopType,
            alternatives: alternativesPayload,
        };

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const result = await response.json();

            if (!response.ok || result.code !== 200) {
                throw new Error(result.error || `Gagal mendapatkan rekomendasi dari server. Status: ${response.status}`);
            }

            const apiResults: FinalResultItem[] = result.data;

            const maxScore = apiResults.reduce((max, item) => Math.max(max, item.Final_Vi), 0);
            const ABSOLUTE_GAP_THRESHOLD = 0.15;
            const RELATIVE_THRESHOLD_PERCENT = 0.8;
            const updatedLocations = selectedLocations.map(loc => {
                const apiResult = apiResults.find(item => item.id === loc.id.toString());

                if (apiResult) {
                    let status: AnalysisResult['recommendationStatus'];
                    const currentScore = apiResult.Final_Vi;

                    if (apiResult.Ranking === 1) {
                        status = 'Rekomendasi';
                    }
                    else if (
                        (maxScore - currentScore) <= ABSOLUTE_GAP_THRESHOLD ||
                        currentScore >= (maxScore * RELATIVE_THRESHOLD_PERCENT)
                    ) {
                        status = 'Alternatif';
                    }
                    else {
                        status = 'Tidak Disarankan';
                    }

                    const popDensity = apiResult.Data_Lapangan.support_count > 15 ? "Tinggi" : apiResult.Data_Lapangan.support_count > 5 ? "Sedang" : "Rendah";
                    const shopTypeLabel = SHOP_TYPES.find(t => t.value === apiResult.Business_Type)?.label || apiResult.Business_Type;

                    return {
                        ...loc,
                        analysis: {
                            recommendationStatus: status,
                            populationDensity: popDensity,
                            competitorCount: apiResult.Data_Lapangan.support_count,
                            averageRent: formatSewaCost(loc.sewa_cost),
                            shopType: shopTypeLabel,
                            radiusKm: analysisInput.radiusKm,
                            aiExplanation: apiResult.Analisa_AI,
                            finalScore: apiResult.Final_Vi,
                            geoScore: apiResult.Scores.Geo,
                            sentimentScore: apiResult.Scores.Sentiment,
                            priceScore: apiResult.Scores.Price_Value,
                            ranking: apiResult.Ranking,
                        }
                    };
                }
                return loc;
            });

            setSelectedLocations(updatedLocations);
            onAnalyze(updatedLocations);

        } catch (err: any) {
            console.error("Analysis Error:", err);
            setError(`Error: ${err.message || `Koneksi ke server gagal. Pastikan server Flask berjalan di ${API_URL}.`}`);
        } finally {
            setIsAnalyzing(false);
        }

    }, [selectedLocations, analysisInput, onAnalyze, formatSewaCost]);

    const LocationCard: React.FC<{ location: LocationItem, index: number, onRemove: (id: number | string) => void }> = ({ location, index, onRemove }) => {
        const [isEditing, setIsEditing] = useState(false);
        const [tempCost, setTempCost] = useState(formatSewaCost(location.sewa_cost));

        const handleCostChange = (event: React.ChangeEvent<HTMLInputElement>) => {
            const rawValue = event.target.value;
            const numericValue = rawValue.replace(/[^0-9]/g, '');
            setTempCost(numericValue);
        };

        const handleBlur = () => {
            const costString = String(tempCost);
            const rawNumericValue = costString.replace(/[^0-9]/g, '');
            let finalCost = parseInt(rawNumericValue, 10) || 0;

            handleLocationChange(location.id, 'sewa_cost', finalCost);
            setTempCost(formatSewaCost(finalCost));
            setIsEditing(false);
        };

        const handleFocus = () => {
            setTempCost(location.sewa_cost.toString());
            setIsEditing(true);
        };

        const chipColorMap: { [key: string]: string } = {
            'Rekomendasi': '#10b981',
            'Alternatif': '#f97316',
            'Tidak Disarankan': '#ef4444',
            'Default': '#4f46e5'
        };
        const status = location.analysis?.recommendationStatus;
        const chipColor = status ? chipColorMap[status] : chipColorMap.Default;


        return (
            <Paper variant="outlined" sx={{ p: 2, position: 'relative', bgcolor: 'white' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                    <Box>
                        <Typography variant="subtitle1" fontWeight="bold" sx={{ color: '#1f2937' }}>
                            {index + 1}. {location.name.split(',')[0]}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {location.name}
                        </Typography>
                    </Box>
                    <IconButton onClick={() => removeLocation(location.id)} size="small" sx={{ ml: 1 }}>
                        <DeleteIcon color="error" fontSize="small" />
                    </IconButton>
                </Box>

                <TextField
                    label="Harga Sewa (Rp/tahun)"
                    value={isEditing ? tempCost : formatSewaCost(location.sewa_cost)}
                    onChange={handleCostChange}
                    onBlur={handleBlur}
                    onFocus={handleFocus}
                    fullWidth
                    size="small"
                    margin="normal"
                    type="text"
                    InputProps={{
                        startAdornment: <InputAdornment position="start">Rp</InputAdornment>,
                        endAdornment: <InputAdornment position="end">/ tahun</InputAdornment>,
                        inputMode: 'numeric'
                    }}
                    helperText={location.sewa_cost === 0 ? "Wajib diisi untuk penilaian Price Value" : ""}
                    error={location.sewa_cost === 0 && !isEditing}
                />

                {status && (
                    <Chip
                        icon={<CheckCircle sx={{ color: 'white!important' }} />}
                        label={status}
                        variant="filled"
                        size="small"
                        sx={{ mt: 1, bgcolor: chipColor, color: 'white', fontWeight: 600 }}
                    />
                )}
            </Paper>
        );
    };


    return (
        <Container maxWidth="lg" sx={{ py: 6 }}>
            <Paper elevation={15} sx={{ width: '100%', borderRadius: 3, overflow: 'hidden' }}>
                <Box sx={{ p: 4, bgcolor: '#4338ca', color: 'white', borderBottom: '4px solid #f97316' }}>
                    <Typography variant="h4" component="h1" fontWeight="extrabold" sx={{ display: 'flex', alignItems: 'center' }}>
                        <MapIcon sx={{ mr: 1, fontSize: 32 }} /> SPPK Lokasi Bisnis
                    </Typography>
                    <Typography variant="subtitle1" sx={{ mt: 0.5, color: 'rgba(255, 255, 255, 0.9)' }}>
                        Pilih Lokasi & Kriteria
                    </Typography>
                </Box>

                <Box sx={{ p: 4 }}>
                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, display: 'flex', alignItems: 'center', color: '#1f2937' }}>
                        <Explore sx={{ mr: 1, color: '#f97316' }} />Tipe Bisnis
                    </Typography>

                    <Box sx={{ flex: 1, minWidth: { sm: '48%' }, mb: 3 }}>
                        <TextField
                            select
                            label="Tipe Toko (Kriteria Bisnis)"
                            value={analysisInput.shopType}
                            onChange={(e) => setAnalysisInput(prev => ({ ...prev, shopType: e.target.value }))}
                            fullWidth
                            size="medium"
                            disabled={isAnalyzing}
                            InputProps={{ startAdornment: <Store sx={{ mr: 1, color: 'text.secondary' }} /> }}
                        >
                            {SHOP_TYPES.map((option) => (
                                <MenuItem key={option.value} value={option.value}>
                                    {option.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Box>

                    <Divider sx={{ my: 4 }} />

                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, display: 'flex', alignItems: 'center', color: '#1f2937' }}>
                        <SearchIcon sx={{ mr: 1, color: '#f97316' }} />Cari & Pilih Lokasi
                    </Typography>

                    <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
                        <TextField
                            fullWidth size="medium" value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setError(''); }}
                            onKeyPress={(e) => { if (e.key === 'Enter') searchNominatim(); }}
                            label="Cari nama jalan/alamat" placeholder="Ex: Malioboro, Tugu Jogja" disabled={isSearching}
                            InputProps={{ startAdornment: <SearchIcon sx={{ color: '#4f46e5', mr: 1 }} /> }}
                        />
                        <Button
                            variant="contained" onClick={searchNominatim}
                            startIcon={isSearching ? <CircularProgress size={20} color="inherit" /> : <SearchIcon />}
                            disabled={isSearching || searchQuery.length < 3}
                            sx={{ bgcolor: '#4f46e5', '&:hover': { bgcolor: '#4338ca' }, minWidth: 120, height: 56 }}
                        >
                            {isSearching ? 'Mencari...' : 'Cari'}
                        </Button>
                    </Box>

                    {searchResults.length > 0 && (
                        <Paper elevation={1} sx={{ mb: 3, maxHeight: 200, overflowY: 'auto', border: '1px solid #d1d5db' }}>
                            <List dense sx={{ py: 0 }}>
                                {searchResults.map((loc) => (
                                    <ListItem key={loc.id} onClick={() => addLocation(loc)}
                                        secondaryAction={
                                            <IconButton edge="end" onClick={() => addLocation(loc)} sx={{ color: '#10b981' }}><AddIcon /></IconButton>
                                        }
                                        sx={{ '&:hover': { bgcolor: '#eef2ff' }, cursor: 'pointer', borderBottom: '1px solid #f3f4f6' }}
                                    >
                                        <ListItemIcon sx={{ minWidth: 35 }}><Explore color="action" /></ListItemIcon>
                                        <ListItemText
                                            primary={<Typography variant="body2" fontWeight="medium">{loc.name.split(',')[0]}</Typography>}
                                            secondary={loc.name}
                                        />
                                    </ListItem>
                                ))}
                            </List>
                        </Paper>
                    )}

                    <LeafletMapContainerDynamic
                        mapCenter={mapCenter}
                        mapZoom={mapZoom}
                        selectedLocations={selectedLocations}
                        setMapCenter={setMapCenter}
                        setMapZoom={setMapZoom}
                        onAddLocation={addLocation}
                        onError={setError}
                    />

                    {error && (<Alert severity="warning" sx={{ mt: 2 }} onClose={() => setError('')}>{error}</Alert>)}

                    <Divider sx={{ my: 4 }} />

                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, display: 'flex', alignItems: 'center', color: '#1f2937' }}>
                        <LocationOn sx={{ mr: 1, color: '#f97316' }} /> {selectedLocations.length} Lokasi Terpilih
                    </Typography>

                    <Box sx={{ minHeight: 60, p: 2, border: '1px solid #e5e7eb', borderRadius: 1.5, mb: 3, bgcolor: '#f9fafb' }}>
                        {selectedLocations.length === 0 ? (
                            <Typography color="text.secondary" fontStyle="italic">Klik di peta atau tambahkan dari hasil pencarian di atas.</Typography>
                        ) : (
                            <Box
                                sx={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 2
                                }}
                            >
                                {selectedLocations.map((loc, index) => (
                                    <Box
                                        key={loc.id}
                                        sx={{
                                            width: {
                                                xs: '100%',
                                                sm: 'calc(50% - 8px)'
                                            }
                                        }}
                                    >
                                        <LocationCard location={loc} index={index} onRemove={removeLocation} />
                                    </Box>
                                ))}
                            </Box>
                        )}
                    </Box>

                    <Button
                        variant="contained" color="warning" fullWidth
                        startIcon={isAnalyzing ? <CircularProgress size={20} color="inherit" /> : <ArrowForward />}
                        onClick={handleRunAnalysis}
                        disabled={selectedLocations.length === 0 || isAnalyzing}
                        sx={{ bgcolor: '#f97316', '&:hover': { bgcolor: '#ea580c' }, fontWeight: 600, px: 3, py: 1.5 }}
                    >
                        {isAnalyzing ? 'Memproses Analisis...' : `Jalankan Analisis pada ${selectedLocations.length} Lokasi`}
                    </Button>
                </Box>
            </Paper>
        </Container>
    );
};

const RootApp: React.FC = () => {
    const [page, setPage] = useState<'selection' | 'result'>('selection');
    const [finalLocations, setFinalLocations] = useState<LocationItem[]>([]);

    const handleAnalysisComplete = useCallback((locations: LocationItem[]) => {
        setFinalLocations(locations);
        setPage('result');
    }, []);

    const handleBackToSelection = useCallback(() => {
        const resetLocations = finalLocations.map(loc => ({
            ...loc,
            analysis: undefined
        }));
        setFinalLocations(resetLocations);
        setPage('selection');
    }, [finalLocations]);


    if (page === 'selection') {
        return <LocationSelectorApp onAnalyze={handleAnalysisComplete} />;
    } else {
        return <LocationAnalysisResult locations={finalLocations} onBack={handleBackToSelection} />;
    }
};

export default RootApp;