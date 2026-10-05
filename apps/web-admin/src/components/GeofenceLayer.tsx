'use client';

import { useEffect, useState } from 'react';
import { useMap, FeatureGroup, Polygon, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-draw/dist/leaflet.draw.css';
import 'leaflet-draw';

interface Geofence {
  id: string;
  name: string;
  polygon: any;
  isActive: boolean;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function GeofenceLayer() {
  const map = useMap();
  const [geofences, setGeofences] = useState<Geofence[]>([]);
  const [featureGroup] = useState(() => new L.FeatureGroup());

  useEffect(() => {
    // Fetch geofences
    fetch(`${API_URL}/api/v1/admin/geofences`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token')}`
      }
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setGeofences(data);
      })
      .catch(err => console.error('Failed to load geofences:', err));
  }, []);

  useEffect(() => {
    map.addLayer(featureGroup);

    const drawControl = new L.Control.Draw({
      position: 'topleft',
      edit: {
        featureGroup: featureGroup,
        poly: { allowIntersection: false }
      },
      draw: {
        polygon: {
          allowIntersection: false,
          showArea: true,
          shapeOptions: { color: '#3b82f6', weight: 3, opacity: 0.8, fillColor: '#3b82f6', fillOpacity: 0.2 }
        },
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false,
        polyline: false,
      }
    });

    map.addControl(drawControl);

    const handleCreated = async (e: any) => {
      const type = e.layerType;
      const layer = e.layer;

      if (type === 'polygon') {
        const geojson = layer.toGeoJSON();
        const coords = geojson.geometry.coordinates[0]; // array of [lng, lat]
        
        // Save to backend
        try {
          const res = await fetch(`${API_URL}/api/v1/admin/geofences`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
              name: `Vùng kiểm soát ${new Date().getTime().toString().slice(-4)}`,
              polygon: geojson.geometry,
              isActive: true
            })
          });
          const newGeofence = await res.json();
          setGeofences(prev => [...prev, newGeofence]);
        } catch (err) {
          console.error('Failed to save polygon', err);
        }
      }
    };

    map.on(L.Draw.Event.CREATED, handleCreated);

    return () => {
      map.removeControl(drawControl);
      map.off(L.Draw.Event.CREATED, handleCreated);
      map.removeLayer(featureGroup);
    };
  }, [map, featureGroup]);

  return (
    <>
      {geofences.map(fence => {
        if (!fence.polygon || !fence.isActive) return null;
        // GeoJSON polygon coordinates are [ [ [lng, lat], ... ] ]
        // Leaflet Polygon needs [ [lat, lng], ... ]
        const coords = fence.polygon.coordinates[0].map((c: number[]) => [c[1], c[0]]);
        
        return (
          <Polygon 
            key={fence.id} 
            positions={coords} 
            pathOptions={{ color: '#ef4444', fillColor: '#ef4444', weight: 2, fillOpacity: 0.15, dashArray: '5, 5' }}
          >
            <Tooltip direction="center" permanent className="bg-transparent border-none text-red-500 font-bold drop-shadow-md text-xs shadow-none">
              {fence.name}
            </Tooltip>
          </Polygon>
        );
      })}
    </>
  );
}
