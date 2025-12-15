'use client'
import React, { useMemo } from 'react';
import {
    Box, Typography, Button, Paper, Container, Chip,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, List, ListItem, ListItemIcon, ListItemText, Divider
} from '@mui/material';
import {
    LocationOn, ArrowBack, CheckCircle, Warning, Cancel, Lightbulb, Map as MapIcon, RateReview, AttachMoney, TrendingUp, Close
} from '@mui/icons-material';

// --- INTERFACE (DARI FILE SEBELUMNYA) ---
export interface AnalysisResult {
    recommendationStatus: 'Rekomendasi' | 'Alternatif' | 'Tidak Disarankan';
    populationDensity: string;
    competitorCount: number;
    averageRent: string; // Sudah di format Rp XX / tahun
    shopType: string;
    radiusKm: number;
    aiExplanation: string[];
    finalScore: number;

    geoScore: number;
    sentimentScore: number;
    priceScore: number;
    ranking: number;
    tags?: string[]; // Ditambahkan berdasarkan data response
}

export interface LocationItem {
    id: number | string;
    name: string;
    lat: number;
    lng: number;
    sewa_cost: number; // Raw cost
    reviews: string[];
    analysis?: AnalysisResult;
}

// --- FUNGSI BANTUAN ---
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

const getScoreColor = (score: number) => {
    if (score >= 0.8) return 'success';
    if (score >= 0.5) return 'warning';
    return 'error';
};

interface LocationAnalysisResultProps {
    locations: LocationItem[];
    onBack: () => void;
}

// --- KOMPONEN UTAMA ---
const LocationAnalysisResult: React.FC<LocationAnalysisResultProps> = ({ locations, onBack }) => {

    const analyzedLocations = locations.filter(loc => loc.analysis);

    const sortedLocations = useMemo(() => {
        const analyzed = locations.filter(loc => loc.analysis);
        analyzed.sort((a, b) => (b.analysis?.finalScore || 0) - (a.analysis?.finalScore || 0));
        const unanalyzed = locations.filter(loc => !loc.analysis);
        return [...analyzed, ...unanalyzed];
    }, [locations]);

    const renderAnalysisCell = (loc: LocationItem) => {
        const analysis = loc.analysis;

        if (!analysis) {
            return (
                <>
                    <TableCell>Belum Dijalankan</TableCell>
                    <TableCell>-</TableCell>
                    <TableCell>-</TableCell>
                    <TableCell>-</TableCell>
                </>
            );
        }

        const { color: statusColor, icon: StatusIcon } = getStatusProps(analysis.recommendationStatus);

        // Map status props untuk Tooltip skor kriteria
        const scoreProps = [
            { label: 'Geografi (Geo)', score: analysis.geoScore, icon: <MapIcon />, tooltip: "Kepadatan Pesaing & Pendukung" },
            { label: 'Sentimen', score: analysis.sentimentScore, icon: <RateReview />, tooltip: "Rata-rata rating ulasan di area sekitar" },
            { label: 'Harga (Price)', score: analysis.priceScore, icon: <AttachMoney />, tooltip: "Nilai relatif harga sewa lokasi" },
        ];


        return (
            <>
                {/* Kolom Status & Final Score */}
                <TableCell>
                    <Chip
                        label={analysis.recommendationStatus}
                        color={statusColor}
                        icon={StatusIcon}
                        size="medium"
                        sx={{ fontWeight: 'bold' }}
                    />
                    <Tooltip title={`Ranking ke-${analysis.ranking} dari ${analyzedLocations.length} lokasi.`}>
                        <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.5 }}>
                            Rank: #{analysis.ranking}
                        </Typography>
                    </Tooltip>
                    <Tooltip title="Nilai Akhir dari Model (0.000 - 1.000)">
                        <Typography variant="body1" display="block" color="primary.main" fontWeight="bold">
                            Score: {analysis.finalScore.toFixed(3)}
                        </Typography>
                    </Tooltip>
                </TableCell>

                {/* Kolom Skor Kriteria (Geo/Sentimen/Harga) */}
                <TableCell>
                    <Box sx={{ mb: 1, p: 1, bgcolor: '#f3f4f6', borderRadius: 1 }}>
                        <Typography variant="body2" fontWeight="bold" sx={{ mb: 0.5 }}>Skor Kriteria (0-1):</Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                            {scoreProps.map((item, i) => (
                                <Tooltip key={i} title={`${item.label}: ${item.tooltip}`}>
                                    <Box sx={{ flexBasis: 'calc(33.33% - 8px)', fontSize: '0.85rem', display: 'flex', alignItems: 'center' }}>
                                        {React.cloneElement(item.icon, { fontSize: "inherit", color: getScoreColor(item.score) })}
                                        <Typography variant="caption" fontWeight="medium" color="text.primary" sx={{ ml: 0.5 }}>
                                            {item.label.substring(0, 3)}: {item.score.toFixed(2)}
                                        </Typography>
                                    </Box>
                                </Tooltip>
                            ))}
                        </Box>
                    </Box>
                    <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                        Kepadatan Pendukung: {analysis.populationDensity} ({analysis.competitorCount} Poin)
                    </Typography>
                    {/* <Typography variant="caption" display="block">
                        Jarak ke Pesaing Terdekat: {analysis.competitorCount > 0 ? `${(analysis.radiusKm).toFixed(2)} km` : 'N/A'} </Typography> */}

                    {/* Tags Analisis (MENGGUNAKAN CHIP) */}
                    {analysis.tags && analysis.tags.length > 0 && (
                        <Box sx={{ mt: 2 }}>
                            <Divider sx={{ mb: 1 }} />
                            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Tags Analisis:</Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                {analysis.tags.map((tag, index) => (
                                    <Chip
                                        key={index}
                                        label={tag}
                                        size="small"
                                        color="default"
                                        sx={{
                                            backgroundColor: '#f1f5f9',
                                            fontWeight: 'medium',
                                            '& .MuiChip-label': { overflow: 'visible', whiteSpace: 'normal', textOverflow: 'clip' }
                                        }}
                                    />
                                ))}
                            </Box>
                        </Box>
                    )}
                </TableCell>

                {/* Kolom Biaya Sewa (averageRent) */}
                <TableCell>
                    <Typography variant="body2" fontWeight="medium" color="error">
                        {analysis.averageRent}
                    </Typography>
                    {/* <Typography variant="caption" color="text.secondary">
                        (Input Anda)
                    </Typography> */}
                </TableCell>

                {/* Kolom Analisa AI */}
                <TableCell>
                    <Tooltip
                        title={
                            <List dense disablePadding sx={{ width: 300 }}>
                                <Typography variant="subtitle2" sx={{ mb: 1, color: '#ffb74d' }}>Analisa Mendalam AI:</Typography>
                                {analysis.aiExplanation.map((reason, i) => (
                                    <ListItem key={i} disablePadding sx={{ py: 0.5 }}>
                                        <ListItemIcon sx={{ minWidth: 25 }}>
                                            <Lightbulb sx={{ fontSize: 14, color: 'white' }} />
                                        </ListItemIcon>
                                        {/* Reason sudah mencakup emoji Unicode seperti \u26a0\ufe0f */}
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
                            icon={<TrendingUp sx={{ color: 'white!important', fontSize: 16 }} />}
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
                        Rekomendasi terbaik untuk Tipe Bisnis: {analyzedLocations[0]?.analysis?.shopType || '—'}
                    </Typography>
                </Box>

                <Box sx={{ p: 4 }}>
                    <Button variant="outlined" onClick={onBack} startIcon={<ArrowBack />} sx={{ mb: 3 }}>
                        Kembali ke Pemilihan Lokasi
                    </Button>

                    <Typography variant="h6" fontWeight="bold" sx={{ mb: 2 }}>
                        Tabel Rekapitulasi Hasil dari {locations.length} Lokasi Terpilih
                    </Typography>
                    <TableContainer component={Paper} elevation={3}>
                        <Table sx={{ minWidth: 1200 }} aria-label="simple table">
                            <TableHead sx={{ bgcolor: '#f3f4f6' }}>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold', width: '5%' }}>Rank</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold', width: '25%' }}>Nama Lokasi</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold', width: '15%' }}>Status & Final Score</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold', width: '35%' }}>Detail Geospasial & Kriteria</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold', width: '10%' }}>Biaya Sewa</TableCell>
                                    <TableCell sx={{ fontWeight: 'bold', width: '10%' }}>Analisa</TableCell>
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
                                        {renderAnalysisCell(loc)}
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