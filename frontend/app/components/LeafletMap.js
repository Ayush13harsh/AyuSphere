'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import { dialablePhone } from '../lib/phone';

// Markers are HTML drawn by the page's own CSS, so no images load from other sites.
const userIcon = L.divIcon({
    className: 'map-you',
    html: '<span class="map-you-ring"></span><span class="map-you-ring r2"></span><span class="map-you-dot"></span>',
    iconSize: [22, 22], iconAnchor: [11, 11],
});
const numberIcon = (n, on) => L.divIcon({
    className: 'map-pin' + (on ? ' is-on' : ''),
    html: `<span><b>${n}</b></span>`,
    iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -30],
});

function Camera({ userLocation, hospitals, active, markers }) {
    const map = useMap();
    useEffect(() => {
        const points = [[userLocation.lat, userLocation.lng], ...hospitals.map((h) => [h.lat, h.lng])];
        if (points.length > 1) map.flyToBounds(L.latLngBounds(points), { padding: [44, 44], maxZoom: 14, duration: 1.2 });
        else map.flyTo(points[0], 13, { duration: 1.2 });
    }, [map, userLocation, hospitals]);
    useEffect(() => {
        if (active == null || !hospitals[active]) return;
        map.flyTo([hospitals[active].lat, hospitals[active].lng], Math.max(map.getZoom(), 15), { duration: 0.9 });
        const marker = markers.current[active];
        if (marker) window.setTimeout(() => marker.openPopup(), 650);
    }, [map, active, hospitals, markers]);
    return null;
}

export default function LeafletMap({ userLocation, hospitals, active, onSelect }) {
    const markers = useRef([]);
    if (!userLocation) return null;
    return (
        <MapContainer center={[userLocation.lat, userLocation.lng]} zoom={12} style={{ height: '100%', width: '100%', borderRadius: 'inherit' }} scrollWheelZoom>
            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Camera userLocation={userLocation} hospitals={hospitals} active={active} markers={markers} />
            <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon} zIndexOffset={1000}>
                <Popup>Search location</Popup>
            </Marker>
            {hospitals.map((h, i) => (
                <Marker key={h.place_id || i} position={[h.lat, h.lng]} icon={numberIcon(i + 1, active === i)}
                    zIndexOffset={active === i ? 900 : 0} ref={(m) => { markers.current[i] = m; }}
                    eventHandlers={{ click: () => onSelect?.(i) }}>
                    <Popup className="care-popup">
                        <strong>{h.name}</strong>
                        {h.address && <span>{h.address}</span>}
                        <em>{h.distance} away</em>
                        <div>
                            {dialablePhone(h.phone) && <a href={`tel:${dialablePhone(h.phone)}`}>Call</a>}
                            <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`} target="_blank" rel="noopener noreferrer">Directions</a>
                        </div>
                    </Popup>
                </Marker>
            ))}
        </MapContainer>
    );
}
