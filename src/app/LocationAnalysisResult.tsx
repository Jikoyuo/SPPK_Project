'use client'
import React, { useMemo } from 'react';
import {
    Box, Typography, Button, Paper, Container, Chip,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, List, ListItem, ListItemIcon, ListItemText
} from '@mui/material';
import {
    LocationOn, ArrowBack, CheckCircle, Warning, Cancel, Lightbulb, Map as MapIcon, RateReview, AttachMoney
} from '@mui/icons-material';

// --- DEFINISI TIPE DATA YANG DIPERLUKAN ---
export interface AnalysisResult {
    recommendationStatus: 'Rekomendasi' | 'Alternatif' | 'Tidak Disarankan';
    populationDensity: string;
    competitorCount: number;
    averageRent: string;
    shopType: string;
    radiusKm: number;
    aiExplanation: string[];
    finalScore: number;

    // BARU: Skor Sub-Kriteria dari BE
    geoScore: number;
    sentimentScore: number;
    priceScore: number;
    ranking: number; // Rank dari BE
}

export interface LocationItem {
    id: number | string;
    name: string;
    lat: number;
    lng: number;
    sewa_cost: number; // Kriteria input
    reviews: string[]; // Kriteria input
    analysis?: AnalysisResult;
}
// ----------------------------

const getStatusProps = (status: 'Rekomendasi' | 'Alternatif' | 'Tidak Disarankan') => {
    switch (status) {
        case 'Rekomendasi':
            return { color: 'success' as 'success', icon: <CheckCircle /> };
        case 'Alternatif':
            return { color: 'warning' as 'warning', icon: <Warning /> };
        case 'Tidak Disarankan':
            return { color: 'error' as 'error', icon: <Cancel /> };
        default:
            return { color: 'default' as 'default', icon: <LocationOn /> };
    }
};

interface LocationAnalysisResultProps {
    locations: LocationItem[];
    onBack: () => void;
}

const LocationAnalysisResult: React.FC<LocationAnalysisResultProps> = ({ locations, onBack }) => {

    const analyzedLocations = locations.filter(loc => loc.analysis);

    // Mengurutkan berdasarkan Final_Vi (Highest first)
    const sortedLocations = useMemo(() => {
        const analyzed = locations.filter(loc => loc.analysis);
        analyzed.sort((a, b) => (b.analysis?.finalScore || 0) - (a.analysis?.finalScore || 0));
        const unanalyzed = locations.filter(loc => !loc.analysis);
        return [...analyzed, ...unanalyzed];
    }, [locations]);

    const renderAnalysisCell = (analysis: AnalysisResult | undefined) => {
        if (!analysis) {
            return (
                <>
                    <TableCell>Belum Dijalankan</TableCell>
                    <TableCell colSpan={3}></TableCell>
                    <TableCell></TableCell>
                </>
            );
        }

        const { color: statusColor, icon: StatusIcon } = getStatusProps(analysis.recommendationStatus);

        return (
            <>
                {/* 1. Status Rekomendasi */}
                <TableCell>
                    <Chip
                        label={analysis.recommendationStatus}
                        color={statusColor}
                        icon={StatusIcon}
                        size="small"
                        sx={{ fontWeight: 'bold' }}
                    />
                    <Tooltip title="Nilai Akhir dari Model (0.000 - 1.000)">
                        <Typography variant="caption" display="block" color="text.secondary" fontWeight="bold">
                            Score: {analysis.finalScore.toFixed(3)}
                        </Typography>
                    </Tooltip>
                </TableCell>

                {/* 2. Detail Kriteria & Skor Sub-Kriteria (Mengganti Grid dengan Flexbox) */}
                <TableCell>
                    <Box sx={{ mb: 1, p: 1, bgcolor: '#f3f4f6', borderRadius: 1 }}>
                        <Typography variant="body2" fontWeight="bold" sx={{ mb: 0.5 }}>Detail Skor (0-1):</Typography>
                        {/* Flex Container untuk 3 Skor */}
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                            {/* Geo Score */}
                            <Box sx={{ flexBasis: 'calc(33.33% - 8px)', fontSize: '0.85rem', display: 'flex', alignItems: 'center' }}>
                                <MapIcon fontSize="small" color="primary" sx={{ mr: 0.5 }} />Geo: {analysis.geoScore.toFixed(2)}
                            </Box>
                            {/* Sentimen Score */}
                            <Box sx={{ flexBasis: 'calc(33.33% - 8px)', fontSize: '0.85rem', display: 'flex', alignItems: 'center' }}>
                                <RateReview fontSize="small" color="secondary" sx={{ mr: 0.5 }} />Sent: {analysis.sentimentScore.toFixed(2)}
                            </Box>
                            {/* Price Score */}
                            <Box sx={{ flexBasis: 'calc(33.33% - 8px)', fontSize: '0.85rem', display: 'flex', alignItems: 'center' }}>
                                <AttachMoney fontSize="small" color="error" sx={{ mr: 0.5 }} />Price: {analysis.priceScore.toFixed(2)}
                            </Box>
                        </Box>
                    </Box>
                    <Typography variant="caption" display="block">
                        **Kepadatan Pendukung:** {analysis.populationDensity} ({analysis.competitorCount})
                    </Typography>
                </TableCell>

                {/* 3. Biaya Sewa */}
                <TableCell>
                    <Typography variant="body2" fontWeight="medium">{analysis.averageRent}</Typography>
                    <Typography variant="caption" color="text.secondary">
                        (Input Pengguna)
                    </Typography>
                </TableCell>

                {/* 4. Analisa AI */}
                <TableCell>
                    <Tooltip
                        title={
                            <List dense disablePadding sx={{ width: 300 }}>
                                <Typography variant="subtitle2" sx={{ mb: 1, color: '#f97316' }}>Analisa Mendalam AI:</Typography>
                                {analysis.aiExplanation.map((reason, i) => (
                                    <ListItem key={i} disablePadding sx={{ py: 0.5 }}>
                                        <ListItemIcon sx={{ minWidth: 25 }}>
                                            <Lightbulb sx={{ fontSize: 14, color: 'white' }} />
                                        </ListItemIcon>
                                        <ListItemText primary={<Typography variant="caption" sx={{ color: 'white' }}>{reason}</Typography>} />
                                    </ListItem>
                                ))}
                            </List>
                        }
                        placement="left"
                    >
                        <Chip
                            label="Lihat Analisa Detail"
                            size="small"
                            sx={{ cursor: 'pointer', bgcolor: '#4f46e5', color: 'white', fontWeight: 'bold' }}
                        />
                    </Tooltip>
                </TableCell>
            </>
        );
    };

    return (
        <Container maxWidth="xl" sx={{ py: 6 }}>
            <Paper elevation={15} sx={{ width: '100%', borderRadius: 3, overflow: 'hidden' }}>
                {/* Header Hasil */}
                <Box sx={{ p: 4, bgcolor: '#10b981', color: 'white', borderBottom: '4px solid #f97316' }}>
                    <Typography variant="h4" component="h1" fontWeight="extrabold">
                        <CheckCircle sx={{ mr: 1, fontSize: 32 }} /> Hasil Analisis Keputusan Lokasi
                    </Typography>
                    <Typography variant="subtitle1" sx={{ mt: 0.5, color: 'rgba(255, 255, 255, 0.9)' }}>
                        Rekomendasi terbaik untuk Tipe Bisnis: **{analyzedLocations[0]?.analysis?.shopType || '—'}**
                    </Typography>
                </Box>

                <Box sx={{ p: 4 }}>
                    <Button variant="outlined" onClick={onBack} startIcon={<ArrowBack />} sx={{ mb: 3 }}>
                        Kembali ke Pemilihan Lokasi
                    </Button>

                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2 }}>
                        Tabel Rekapitulasi Hasil ({locations.length} Lokasi)
                    </Typography>
                    <TableContainer component={Paper} elevation={3}>
                        <Table sx={{ minWidth: 1000 }} aria-label="simple table">
                            <TableHead sx={{ bgcolor: '#f3f4f6' }}>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Rank</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Nama Lokasi</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Status & Final Score</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Skor Kriteria (Geo/Sentimen/Harga)</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Biaya Sewa</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Analisa AI</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {sortedLocations.map((loc, index) => (
                                    <TableRow
                                        key={loc.id}
                                        sx={{
                                            '&:last-child td, &:last-child th': { border: 0 },
                                            bgcolor: loc.analysis?.recommendationStatus === 'Rekomendasi' ? '#e6fff0' :
                                                loc.analysis?.recommendationStatus === 'Alternatif' ? '#fffbe6' :
                                                    'inherit'
                                        }}
                                    >
                                        <TableCell component="th" scope="row">
                                            <Chip
                                                // Gunakan index+1 karena sudah diurutkan (Ranking)
                                                label={loc.analysis ? `#${index + 1}` : '-'}
                                                color={loc.analysis?.recommendationStatus === 'Rekomendasi' ? 'success' : 'default'}
                                                size="medium"
                                                sx={{ fontWeight: 'bold', minWidth: 40 }}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Tooltip title={`Lat: ${loc.lat.toFixed(6)}, Lng: ${loc.lng.toFixed(6)}`} placement="right">
                                                <Typography variant="body1" fontWeight="medium">{loc.name.split(',')[0]}</Typography>
                                            </Tooltip>
                                            <Typography variant="caption" color="text.secondary">
                                                {loc.name.substring(loc.name.split(',')[0].length + 2, 80)}...
                                            </Typography>
                                        </TableCell>
                                        {renderAnalysisCell(loc.analysis)}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Box>
            </Paper>
        </Container>
    );
};

export default LocationAnalysisResult;