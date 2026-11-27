// jsdom leaves layout out: Leaflet measures a 0×0 map there, which it
// tolerates. Nothing else needs stubbing; the finder guards scrollIntoView
// and matchMedia itself.
export {};
