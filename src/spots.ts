import type { Where } from "./game/game.ts";

/**
 * Famous streets to start from. Each one was loaded and checked: thousands of mapped buildings, a drivable
 * street near the centre point. The first ones get a button; "Surprise me" picks from all of them.
 */
export const FEATURED: Where[] = [
  { area: "Shibuya", city: "Tokyo", country: "JP", lat: 35.6595, lon: 139.7005 },
  { area: "Times Square", city: "New York", country: "US", lat: 40.758, lon: -73.9855 },
  { area: "Soho", city: "London", country: "GB", lat: 51.5136, lon: -0.1336 },
  { area: "Le Marais", city: "Paris", country: "FR", lat: 48.859, lon: 2.36 },
  { area: "Koramangala", city: "Bengaluru", country: "IN", lat: 12.9352, lon: 77.6245 },
  { area: "Gangnam", city: "Seoul", country: "KR", lat: 37.498, lon: 127.0276 },
  { area: "Roma Norte", city: "Mexico City", country: "MX", lat: 19.417, lon: -99.161 },
  { area: "Mong Kok", city: "Hong Kong", country: "HK", lat: 22.319, lon: 114.17 },
  { area: "Yaba", city: "Lagos", country: "NG", lat: 6.5095, lon: 3.3711 },
];

export const MORE: Where[] = [
  { area: "Bandra West", city: "Mumbai", country: "IN", lat: 19.0607, lon: 72.8362 },
  { area: "Connaught Place", city: "Delhi", country: "IN", lat: 28.6315, lon: 77.2167 },
  { area: "The Mission", city: "San Francisco", country: "US", lat: 37.7599, lon: -122.4148 },
  { area: "Hollywood", city: "Los Angeles", country: "US", lat: 34.1016, lon: -118.33 },
  { area: "Wicker Park", city: "Chicago", country: "US", lat: 41.9088, lon: -87.6776 },
  { area: "Kensington Market", city: "Toronto", country: "CA", lat: 43.6545, lon: -79.4005 },
  { area: "Kreuzberg", city: "Berlin", country: "DE", lat: 52.499, lon: 13.418 },
  { area: "Trastevere", city: "Rome", country: "IT", lat: 41.889, lon: 12.47 },
  { area: "Gràcia", city: "Barcelona", country: "ES", lat: 41.4025, lon: 2.1565 },
  { area: "De Pijp", city: "Amsterdam", country: "NL", lat: 52.354, lon: 4.893 },
  { area: "Bairro Alto", city: "Lisbon", country: "PT", lat: 38.7115, lon: -9.146 },
  { area: "Beyoğlu", city: "Istanbul", country: "TR", lat: 41.0345, lon: 28.978 },
  { area: "Downtown", city: "Cairo", country: "EG", lat: 30.048, lon: 31.24 },
  { area: "CBD", city: "Nairobi", country: "KE", lat: -1.284, lon: 36.823 },
  { area: "Shinjuku", city: "Tokyo", country: "JP", lat: 35.6938, lon: 139.7034 },
  { area: "Hongdae", city: "Seoul", country: "KR", lat: 37.5563, lon: 126.9236 },
  { area: "Silom", city: "Bangkok", country: "TH", lat: 13.728, lon: 100.53 },
  { area: "District 1", city: "Ho Chi Minh City", country: "VN", lat: 10.774, lon: 106.701 },
  { area: "Chinatown", city: "Singapore", country: "SG", lat: 1.284, lon: 103.844 },
  { area: "Surry Hills", city: "Sydney", country: "AU", lat: -33.886, lon: 151.211 },
  { area: "Palermo", city: "Buenos Aires", country: "AR", lat: -34.588, lon: -58.425 },
  { area: "Copacabana", city: "Rio de Janeiro", country: "BR", lat: -22.968, lon: -43.185 },
];

export const EVERYWHERE = [...FEATURED, ...MORE];
