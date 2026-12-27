'use client';

import { useEffect, useState } from 'react';
import { useMap, Polygon, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-draw/dist/leaflet.draw.css';
import 'leaflet-draw';
import { authFetch } from '@/lib/auth';
import { operationalFetch } from '@/lib/operationalCache';

export interface Geofence {
  id: string;
  name: string;
  polygon: any;
  isActive: boolean;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface GeofenceLayerProps {
  initialGeofences?: Geofence[];
}

export default function GeofenceLayer({ initialGeofences }: GeofenceLayerProps) {
  const map = useMap();
  const [geofences, setGeofences] = useState<Geofence[]>(initialGeofences || []);
  const [featureGroup] = useState(() => new L.FeatureGroup());

  useEffect(() => {
    if (initialGeofences && initialGeofences.length > 0) {
      setGeofences(initialGeofences);
      return;
    }

    // Fallback fetch only if initialGeofences was not provided. B255: shares useRealtimeTracking's read of the same list
    // (in flight or cached), so the overview page asks the API for it once.
    operationalFetch(`${API_URL}/api/v1/admin/geofences`)
      .then(res => res.ok ? res.json() : [])
      .then(data => {
        if (Array.isArray(data)) setGeofences(data);
      })
      .catch(err => console.error('Failed to load geofences:', err));
  }, [initialGeofences]);

  useEffect(() => {
    map.addLayer(featureGroup);

    const drawControl = new L.Control.Draw({
      position: 'topleft',
      edit: {
        featureGroup: featureGroup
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
        
        // Save to backend using authFetch with valid JWT token
        try {
          const res = await authFetch(`${API_URL}/api/v1/admin/geofences`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              name: `Vùng kiểm soát ${new Date().getTime().toString().slice(-4)}`,
              polygon: geojson.geometry,
              isActive: true
            })
          });
          if (res.ok) {
            const newGeofence = await res.json();
            setGeofences(prev => [...prev, newGeofence]);
          }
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
