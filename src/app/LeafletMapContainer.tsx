// src/app/LeafletMapContainer.tsx
'use client';

import React, { useMemo, useCallback } from 'react';
import ReactDOMServer from 'react-dom/server';
import {
    Box, Typography, IconButton, Tooltip,
} from '@mui/material';
import {
    LocationOn, CheckCircle, MyLocation,
} from '@mui/icons-material';
import {
    MapContainer, TileLayer, Marker, useMapEvents, useMap, Popup,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { LocationItem } from './LocationAnalysisResult';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const DEFAULT_CENTER = { lat: -7.7956, lng: 110.3695 };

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

const formatSewaCost = (cost: number) => {
    return `Rp ${cost.toLocaleString('id-ID')}`.replace(/,00$/, '');
};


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
    onAddLocation: (loc: Omit<LocationItem, 'id' | 'reviews'> & { reviews: string[], sewa_cost: number }) => void;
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

interface LeafletMapContainerProps {
    mapCenter: { lat: number; lng: number };
    mapZoom: number;
    selectedLocations: LocationItem[];
    setMapCenter: React.Dispatch<React.SetStateAction<{ lat: number; lng: number; }>>;
    setMapZoom: React.Dispatch<React.SetStateAction<number>>;
    onAddLocation: (loc: Omit<LocationItem, 'id' | 'reviews'> & { reviews: string[], sewa_cost: number }) => void;
    onError: (msg: string) => void;
}

const LeafletMapContainer: React.FC<LeafletMapContainerProps> = ({
    mapCenter, mapZoom, selectedLocations, setMapCenter, setMapZoom, onAddLocation, onError
}) => {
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
                <LocationClickHandler onAddLocation={onAddLocation} onError={onError} />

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
                            {loc.sewa_cost > 0 && (
                                <Typography variant="caption" color="text.primary" display="block">
                                    Sewa: {formatSewaCost(loc.sewa_cost)} / thn
                                </Typography>
                            )}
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
};

export default LeafletMapContainer;