const HONG_KONG_OFFSET = 8 * 60 * 60 * 1000;

export function hongKongDate(now = new Date()) {
  return new Date(now.getTime() + HONG_KONG_OFFSET).toISOString().slice(0, 10);
}
