/**
 * Where one road-snapped route leaves another.
 *
 * Both routes on the map are polylines on the road network (Valhalla's truck
 * route, and Valhalla's map match of our best trip). Walking one of them in
 * 200 m steps, a point farther than THRESHOLD_M from every segment of the
 * other route is "off" it. A run of off points longer than MIN_KM is one
 * stretch where the two take different roads. Those stretches are what the
 * map highlights and numbers.
 *
 * The ends are not special-cased. A trip starts at the terminal geofence
 * edge and the truck route at the pin, a few hundred metres apart. MIN_KM is
 * what keeps that from reading as a different road.
 */
export type LatLng = [number, number];
export interface Divergence {
    /** The stretch, including the points where it leaves and rejoins. */
    points: LatLng[];
    km: number;
    /** Halfway along the stretch, for its numbered badge. */
    mid: LatLng;
}
/** Google's encoded polyline, precision 5 by default (what both routes use). */
export declare function decodePolyline(encoded: string, precision?: number): LatLng[];
export declare function pathKm(p: LatLng[]): number;
/** The stretches of `route` that are off `other`, longest first up to MAX_SHOWN, returned in driving order. */
export declare function divergences(route: LatLng[], other: LatLng[]): Divergence[];
