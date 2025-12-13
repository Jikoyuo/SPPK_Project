'use client'
import React, { useState, useCallback, useMemo } from 'react';
import ReactDOMServer from 'react-dom/server';
import {
    Box, Typography, Button, TextField, Chip, Paper, Alert,
    List, ListItem, ListItemText, ListItemIcon, CircularProgress,
    IconButton, Divider, Tooltip, MenuItem, Container, InputAdornment
} from '@mui/material';
import {
    LocationOn, Close as CloseIcon, Delete as DeleteIcon,
    Add as AddIcon, Search as SearchIcon, CheckCircle,
    MyLocation, Explore, Map as MapIcon, ArrowForward, AttachMoney, RateReview, Store
} from '@mui/icons-material';
import {
    MapContainer, TileLayer, Marker, useMapEvents, useMap, Popup
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import LocationAnalysisResult, { LocationItem, AnalysisResult } from './LocationAnalysisResult';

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

// Interface untuk memproses respons dari Backend
interface FinalResultItem {
    id: string;
    Business_Type: string;
    Final_Vi: number;
    Scores: { Geo: number; Sentiment: number; Price_Value: number; };
    Data_Lapangan: { competitor_dist: number; support_count: number; radius_km: number; };
    Analisa_AI: string[];
    Ranking: number;
}

const createCustomMUIIcon = (IconComponent: React.ElementType, color: string) => {
    const iconHtml = ReactDOMServer.renderToString(
        <Box sx={{ color: color, fontSize: '36px', transform: 'translateY(-30px)' }}>
            <IconComponent fontSize="inherit" />
        </Box>
    );

    return L.divIcon({
        html: iconHtml,
        className: 'leaflet-data-marker',
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        popupAnchor: [0, -36]
    });
};

const selectedMUIIcon = createCustomMUIIcon(LocationOn, '#4f46e5');
const recommendedMUIIcon = createCustomMUIIcon(CheckCircle, '#10b981');


const GeoLocationController: React.FC<{ setMapCenter: React.Dispatch<React.SetStateAction<{ lat: number; lng: number; }>>, setMapZoom: React.Dispatch<React.SetStateAction<number>> }> = ({ setMapCenter, setMapZoom }) => {
    const map = useMap();

    const goToUserLocation = useCallback(() => {
        map.locate({ setView: false, maxZoom: 16 }).on("locationfound", function (e) {
            const newCenter = { lat: e.latlng.lat, lng: e.latlng.lng };
            setMapCenter(newCenter);
            setMapZoom(16);
            map.flyTo(e.latlng, 16);
        }).on("locationerror", function (e) {
            alert(`Gagal menemukan lokasi Anda: ${e.message}. Pastikan GPS browser aktif.`);
        });
    }, [map, setMapCenter, setMapZoom]);

    return (
        <Tooltip title="Gunakan Lokasi Saya (GPS)" placement="left">
            <IconButton
                onClick={goToUserLocation}
                sx={{
                    position: 'absolute', top: 10, right: 10, zIndex: 1000,
                    bgcolor: 'white', boxShadow: 3, '&:hover': { bgcolor: '#f0f0f0' }
                }}
            >
                <MyLocation color="primary" />
            </IconButton>
        </Tooltip>
    );
};

const LocationClickHandler: React.FC<{
    onAddLocation: (loc: Omit<LocationItem, 'id' | 'sewa_cost' | 'reviews'> & { sewa_cost: number; reviews: string[] }) => void;
    onError: (msg: string) => void;
}> = ({ onAddLocation, onError }) => {
    const map = useMapEvents({
        async click(e) {
            onError('');
            const { lat, lng } = e.latlng;
            map.getContainer().style.cursor = 'wait';

            try {
                const url = `${NOMINATIM_URL}/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`;
                const response = await fetch(url);
                const data = await response.json();

                let name = data.display_name || `Lokasi Peta ${lat.toFixed(4)}, ${lng.toFixed(4)}`;

                onAddLocation({ name: name, lat, lng, sewa_cost: 0, reviews: [] });

            } catch (error) {
                onError('Gagal mendapatkan nama lokasi (Reverse Geocoding). Ditambahkan dengan koordinat.');
                onAddLocation({
                    name: `Lokasi Peta ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
                    lat, lng, sewa_cost: 0, reviews: []
                });
            } finally {
                map.getContainer().style.cursor = 'grab';
            }
        },
    });
    return null;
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
            prev.map(loc => (loc.id === id ? { ...loc, [field]: value } : loc))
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

    // --- PERUBAHAN KRITIS: Memperbaiki Payload Request API & Logika Penentuan Status ---
    const handleRunAnalysis = useCallback(async () => {
        if (selectedLocations.length === 0) {
            alert('Pilih minimal satu lokasi di peta terlebih dahulu!');
            return;
        }

        setIsAnalyzing(true);
        setError('');

        const alternativesPayload: { [key: string]: { lat: number, lon: number } } = {};
        selectedLocations.forEach(loc => {
            alternativesPayload[loc.id.toString()] = {
                lat: loc.lat,
                lon: loc.lng,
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

            // 1. Cari Skor Maksimum (Rank 1)
            const maxScore = apiResults.reduce((max, item) => Math.max(max, item.Final_Vi), 0);

            // Ambang batas Gap
            const ABSOLUTE_GAP_THRESHOLD = 0.15;
            const RELATIVE_THRESHOLD_PERCENT = 0.8;

            // 2. Tentukan status untuk setiap lokasi
            const updatedLocations = selectedLocations.map(loc => {
                const apiResult = apiResults.find(item => item.id === loc.id.toString());

                if (apiResult) {
                    let status: AnalysisResult['recommendationStatus'];
                    const currentScore = apiResult.Final_Vi;

                    if (apiResult.Ranking === 1) {
                        // Rank 1 selalu Rekomendasi
                        status = 'Rekomendasi';
                    }
                    // Logika Baru: Lokasi alternatif jika skornya dekat dengan Rank 1 (beda tipis)
                    else if (
                        (maxScore - currentScore) <= ABSOLUTE_GAP_THRESHOLD || // Gap absolut kecil
                        currentScore >= (maxScore * RELATIVE_THRESHOLD_PERCENT) // Atau relatif skornya tinggi
                    ) {
                        status = 'Alternatif';
                    }
                    // Jika gapnya jauh, maka Tidak Disarankan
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
                            averageRent: `Rp ${(loc.sewa_cost || 0).toLocaleString('id-ID')} / tahun`,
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

    }, [selectedLocations, analysisInput, onAnalyze]);
    // --- AKHIR PERUBAHAN KRITIS ---

    const renderLeafletMap = useMemo(() => {
        return (
            <Box sx={{ position: 'relative', width: '100%', height: 380, borderRadius: 2, overflow: 'hidden', boxShadow: 3 }}>
                <MapContainer
                    key={`${mapCenter.lat}-${mapCenter.lng}-${mapZoom}`}
                    center={[mapCenter.lat, mapCenter.lng]}
                    zoom={mapZoom}
                    scrollWheelZoom={true}
                    style={{ height: '100%', width: '100%', zIndex: 1 }}
                >
                    <TileLayer
                        attribution='&copy; <a href="http://osm.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    <GeoLocationController setMapCenter={setMapCenter} setMapZoom={setMapZoom} />
                    <LocationClickHandler onAddLocation={addLocation} onError={setError} />

                    {selectedLocations.map((loc) => (
                        <Marker
                            key={loc.id}
                            position={[loc.lat, loc.lng]}
                            icon={loc.analysis?.recommendationStatus === 'Rekomendasi' ? recommendedMUIIcon : selectedMUIIcon}
                        >
                            <Popup>
                                <Typography variant="body2" fontWeight="bold" color="primary">{loc.name.split(',')[0]}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Lat: {loc.lat.toFixed(6)}, Lng: {loc.lng.toFixed(6)}
                                </Typography>
                                {loc.analysis && (
                                    <Box sx={{ mt: 1, p: 0.5, bgcolor: '#eef2ff', borderRadius: 0.5 }}>
                                        <Typography variant="caption" fontWeight="bold" sx={{ color: '#4f46e5' }}>
                                            Status: {loc.analysis.recommendationStatus}
                                        </Typography>
                                    </Box>
                                )}
                            </Popup>
                        </Marker>
                    ))}
                </MapContainer>
            </Box>
        );
    }, [selectedLocations, mapCenter, mapZoom, addLocation]);


    const LocationChip: React.FC<{ location: LocationItem, onRemove: (id: number | string) => void }> = ({ location, onRemove }) => {
        const status = location.analysis?.recommendationStatus;
        const colorMap: { [key: string]: string } = {
            'Rekomendasi': '#10b981',
            'Alternatif': '#f97316',
            'Tidak Disarankan': '#ef4444',
            'Default': '#4f46e5'
        };
        const chipColor = status ? colorMap[status] : colorMap.Default;

        return (
            <Tooltip title={location.name} placement="top" arrow>
                <Chip
                    icon={status ? <CheckCircle sx={{ color: 'white!important' }} /> : <LocationOn sx={{ color: 'white!important' }} />}
                    label={location.name.split(',')[0]}
                    onDelete={() => onRemove(location.id)}
                    variant="filled"
                    deleteIcon={<CloseIcon sx={{ color: 'white!important' }} />}
                    sx={{
                        mr: 1.5, mb: 1, bgcolor: chipColor, color: 'white', fontWeight: 600,
                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
                        '&:hover': { bgcolor: chipColor.replace('5', '6').replace('4', '3').replace('0', '0') },
                        maxWidth: '180px',
                    }}
                />
            </Tooltip>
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
                        <Explore sx={{ mr: 1, color: '#f97316' }} /> 1. Parameter Bisnis
                    </Typography>

                    {/* Grid diganti dengan Flexbox */}
                    <Box
                        sx={{
                            display: 'flex',
                            gap: 2,
                            mb: 3,
                            flexDirection: { xs: 'column', sm: 'row' } // Stack on small screens, side-by-side on large
                        }}
                    >
                        {/* Item 1: Tipe Toko */}
                        <Box sx={{ flex: 1, minWidth: { sm: '48%' } }}>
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

                        {/* Item 2: Radius Analisis */}
                        <Box sx={{ flex: 1, minWidth: { sm: '48%' } }}>
                            <TextField
                                label="Radius Analisis (KM)"
                                type="number"
                                value={analysisInput.radiusKm}
                                onChange={(e) => setAnalysisInput(prev => ({ ...prev, radiusKm: parseInt(e.target.value) || 1 }))}
                                inputProps={{ min: 1, max: 10 }}
                                fullWidth
                                size="medium"
                                disabled={isAnalyzing}
                                helperText="Area pencarian pesaing/pendukung di sekitar lokasi."
                            />
                        </Box>
                    </Box>

                    <Divider sx={{ my: 4 }} />

                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, display: 'flex', alignItems: 'center', color: '#1f2937' }}>
                        <SearchIcon sx={{ mr: 1, color: '#f97316' }} /> 2. Cari & Pilih Lokasi (Klik Peta atau Cari)
                    </Typography>

                    <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
                        <TextField
                            fullWidth size="medium" value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setError(''); }}
                            onKeyPress={(e) => { if (e.key === 'Enter') searchNominatim(); }}
                            label="Cari nama jalan/alamat (fokus Yogyakarta)" placeholder="Ex: Malioboro, Tugu Jogja" disabled={isSearching}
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

                    {renderLeafletMap}
                    {error && (<Alert severity="warning" sx={{ mt: 2 }} onClose={() => setError('')}>{error}</Alert>)}

                    <Divider sx={{ my: 4 }} />

                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, display: 'flex', alignItems: 'center', color: '#1f2937' }}>
                        <LocationOn sx={{ mr: 1, color: '#f97316' }} /> 3. Data Alternatif Lokasi ({selectedLocations.length})
                    </Typography>

                    <Box sx={{ minHeight: 60, p: 2, border: '1px solid #e5e7eb', borderRadius: 1.5, mb: 3, bgcolor: '#fff' }}>
                        {selectedLocations.length === 0 ? (
                            <Typography color="text.secondary" fontStyle="italic">Klik di peta atau tambahkan dari hasil pencarian di atas.</Typography>
                        ) : (
                            // Grid diganti dengan Flexbox untuk daftar lokasi
                            <Box
                                sx={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 2
                                }}
                            >
                                {selectedLocations.map((loc, index) => (
                                    // Item lokasi (sebelumnya Grid item xs=12 sm=6)
                                    <Box
                                        key={loc.id}
                                        sx={{
                                            width: {
                                                xs: '100%',
                                                sm: 'calc(50% - 8px)'
                                            } // Membuat 2 kolom di layar sm ke atas
                                        }}
                                    >
                                        <Paper variant="outlined" sx={{ p: 2, position: 'relative' }}>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                                <Typography variant="subtitle1" fontWeight="bold" color="#4f46e5">
                                                    {index + 1}. {loc.name.split(',')[0]}
                                                </Typography>
                                                <IconButton onClick={() => removeLocation(loc.id)} size="small">
                                                    <DeleteIcon color="error" fontSize="small" />
                                                </IconButton>
                                            </Box>

                                            <Tooltip title={`Lat: ${loc.lat}, Lng: ${loc.lng}`}>
                                                <TextField
                                                    label="Biaya Sewa Tahunan (Rp)" fullWidth size="small" type="number"
                                                    value={loc.sewa_cost} sx={{ mb: 1 }}
                                                    onChange={(e) => handleLocationChange(loc.id, 'sewa_cost', parseInt(e.target.value) || 0)}
                                                    InputProps={{ startAdornment: <InputAdornment position="start"><AttachMoney /></InputAdornment> }}
                                                />
                                            </Tooltip>
                                            <TextField
                                                label="Review Pelanggan (Pisahkan dengan baris baru)" fullWidth multiline rows={2} size="small"
                                                value={loc.reviews.join('\n')}
                                                onChange={(e) => handleLocationChange(loc.id, 'reviews', e.target.value.split('\n').filter(r => r.trim() !== ''))}
                                                helperText="Masukkan review lokasi (opsional) untuk sentiment analysis."
                                                InputProps={{ startAdornment: <InputAdornment position="start"><RateReview /></InputAdornment> }}
                                            />
                                        </Paper>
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
                        {isAnalyzing ? 'Memproses Analisis SPPK...' : `Jalankan Analisis SPPK pada ${selectedLocations.length} Lokasi`}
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