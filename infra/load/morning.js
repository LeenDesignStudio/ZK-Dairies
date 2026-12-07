import http from 'k6/http';
import { check, sleep } from 'k6';

const base = __ENV.BASE_URL || 'http://localhost:3001';
const smoke = __ENV.SMOKE === '1';
const customers = 5000;
const riders = 100;
const windowMinutes = '30m';

export const options = smoke
  ? { vus: 2, duration: '10s', thresholds: { http_req_failed: ['rate<0.01'] } }
  : {
      scenarios: {
        customers: {
          executor: 'constant-arrival-rate',
          exec: 'openApp',
          rate: customers,
          timeUnit: windowMinutes,
          duration: windowMinutes,
          preAllocatedVUs: 20,
          maxVUs: 200,
        },
        riders: {
          executor: 'constant-vus',
          exec: 'syncRider',
          vus: riders,
          duration: windowMinutes,
        },
      },
      thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<800'],
      },
    };

export function setup() {
  if (smoke) {
    return;
  }
  if (!__ENV.CUSTOMER_TOKEN || !__ENV.RIDER_TOKEN) {
    throw new Error('Set CUSTOMER_TOKEN and RIDER_TOKEN, or run with SMOKE=1');
  }
}

export default function () {
  const response = http.get(`${base}/catalog/products`);
  check(response, { catalog: (row) => row.status === 200 });
}

export function openApp() {
  const headers = { Authorization: `Bearer ${__ENV.CUSTOMER_TOKEN}` };
  const home = http.get(`${base}/me`, { headers });
  const deliveries = http.get(`${base}/me/deliveries`, { headers });
  check(home, { home: (row) => row.status === 200 });
  check(deliveries, { deliveries: (row) => row.status === 200 });
}

export function syncRider() {
  const headers = { Authorization: `Bearer ${__ENV.RIDER_TOKEN}`, 'Content-Type': 'application/json' };
  const home = http.get(`${base}/run`, { headers });
  const point = http.post(`${base}/run/location`, JSON.stringify({ lat: 31.5204, lng: 74.3587 }), { headers });
  check(home, { run: (row) => row.status === 200 });
  check(point, { location: (row) => row.status === 200 });
  sleep(45);
}
