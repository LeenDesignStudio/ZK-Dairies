/** Peak morning from the plan: customers opening the app, and riders syncing, inside 30 minutes. */
export const PEAK = {
  customers: 5000,
  riders: 100,
  windowMinutes: 30,
  locationSeconds: 45,
};

export function opensPerSecond(customers = PEAK.customers, windowMinutes = PEAK.windowMinutes) {
  return customers / (windowMinutes * 60);
}

/** One location post per rider each time the interval elapses. */
export function riderPings(riders = PEAK.riders, windowMinutes = PEAK.windowMinutes, locationSeconds = PEAK.locationSeconds) {
  return riders * Math.floor((windowMinutes * 60) / locationSeconds);
}

/** Each open reads the home screen and the delivery list. */
export function customerCalls(customers = PEAK.customers) {
  return customers * 2;
}
