// Original tracks, authored as control points of a closed Catmull-Rom spline.
export interface TrackDef { name: string; grass: number; points: [number, number][]; width: number }

export const TRACKS: TrackDef[] = [
  {
    name: 'Harbor Loop',
    grass: 0x13261c,
    width: 190,
    points: [[600, 1600], [1500, 1720], [2400, 1620], [2780, 1250], [2620, 820], [2220, 640], [1880, 900], [1500, 1020], [1130, 760], [1300, 430], [900, 250], [450, 430], [330, 900], [380, 1320]],
  },
  {
    name: 'Pine Ridge',
    grass: 0x152a1e,
    width: 180,
    points: [[520, 1720], [1400, 1780], [2200, 1720], [2720, 1500], [2760, 1100], [2420, 960], [2000, 1170], [1640, 1060], [1700, 720], [2300, 560], [2620, 360], [2100, 190], [1200, 250], [700, 360], [430, 720], [820, 1000], [900, 1320], [440, 1420]],
  },
];
