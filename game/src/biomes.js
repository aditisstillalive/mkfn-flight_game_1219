// The five landscapes of Thermal. Each biome is data: how its ground is shaped, how it is painted,
// what grows or stands on it, and how strong its air is. terrain.js, props.js and airmass.js read these.

export const BIOMES = {
  meadow: {
    id: 'meadow', name: 'Meadow Downs', seed: 11,
    shape: 'rolling', base: 60, relief: 220, scale: 1 / 2600,
    colors: { low: '#6f9a45', mid: '#8fae4f', high: '#a7a65a', rock: '#8a8068', snow: '#f2f4f7', sand: '#d9c58a', water: '#3f7f9e', field: ['#c9b44a', '#7ea845', '#a9c25a', '#b98f3e'] },
    trees: { density: 0.55, kind: 'broadleaf', colors: ['#3e6b2c', '#4f7d32', '#5b8a3a'] },
    water: true, fields: true,
    backdrop: ['#8fa7b8', '#6f8f86', '#557a55'],
    air: { thermals: 14, thermalStrength: [1.8, 3.4], sinkZones: 5, storms: 0, wind: [3, 250] },
  },
  coast: {
    id: 'coast', name: 'Gull Cliffs', seed: 23,
    shape: 'cliffs', base: 0, relief: 190, scale: 1 / 1900,
    colors: { low: '#7fa152', mid: '#93a85e', high: '#b0aa72', rock: '#9d9182', snow: '#ffffff', sand: '#e6d4a0', water: '#2d7ea6', field: ['#9fbf5c', '#86a94c'] },
    trees: { density: 0.18, kind: 'pine', colors: ['#3d5f3a', '#47693f'] },
    water: true, fields: false,
    backdrop: ['#9cc0d6', '#7fa3b0', '#6a8f84'],
    air: { thermals: 6, thermalStrength: [1.2, 2.4], sinkZones: 3, storms: 0, wind: [11, 270] },
  },
  desert: {
    id: 'desert', name: 'Redstone Mesas', seed: 37,
    shape: 'mesas', base: 20, relief: 340, scale: 1 / 2300,
    colors: { low: '#d6a46a', mid: '#c98a52', high: '#b5683e', rock: '#9b4f31', snow: '#f0e0c8', sand: '#e7c189', water: '#3f8e9e', field: ['#cfa064'] },
    trees: { density: 0.06, kind: 'shrub', colors: ['#7d7a3e', '#8c8447'] },
    water: false, fields: false,
    backdrop: ['#e3b48c', '#c98a6a', '#a8655a'],
    air: { thermals: 16, thermalStrength: [2.6, 4.8], sinkZones: 7, storms: 0, wind: [4, 200] },
  },
  alpine: {
    id: 'alpine', name: 'High Tarn Alps', seed: 53,
    shape: 'alps', base: 380, relief: 1900, scale: 1 / 3400,
    colors: { low: '#5f8a43', mid: '#6d7f4a', high: '#8a8676', rock: '#7d7a78', snow: '#f4f6fb', sand: '#c9bb94', water: '#4d8fae', field: ['#86a84c', '#9ab55a'] },
    trees: { density: 0.75, kind: 'pine', colors: ['#2f5232', '#36603a', '#2a4a2f'] },
    water: true, fields: true,
    backdrop: ['#c3cde0', '#93a2c0', '#6f7ea0'],
    air: { thermals: 12, thermalStrength: [2.4, 4.2], sinkZones: 6, storms: 0, wind: [3, 300] },
  },
  city: {
    id: 'city', name: 'Lantern City', seed: 71,
    shape: 'basin', base: 30, relief: 260, scale: 1 / 2400,
    colors: { low: '#4f6a46', mid: '#5f7550', high: '#7a7a62', rock: '#6f6a62', snow: '#dfe6ee', sand: '#a99a7a', water: '#2a4f6a', field: ['#5d7448', '#6b7c4e'] },
    trees: { density: 0.35, kind: 'broadleaf', colors: ['#2f4f2c', '#38592f'] },
    water: true, fields: false, city: true,
    backdrop: ['#3b4a6a', '#2c3856', '#222c44'],
    air: { thermals: 8, thermalStrength: [1.4, 2.6], sinkZones: 5, storms: 4, wind: [6, 230] },
  },
};

export const BIOME_ORDER = ['meadow', 'coast', 'desert', 'alpine', 'city'];
