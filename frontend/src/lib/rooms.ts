export const bedNumber = (index: number): string => {
  if (!Number.isInteger(index) || index < 0) throw new Error('Bed index cannot be negative.');
  let value = '', n = index + 1;
  while (n > 0) { value = String.fromCharCode(65 + (n - 1) % 26) + value; n = Math.floor((n - 1) / 26); }
  return value;
};
export const roomNumber = (floor: number, room: number, roomsPerFloor: number): string => roomsPerFloor <= 99 && floor <= 21474836 ? String(floor * 100 + room) : `${floor}-${String(room).padStart(3, '0')}`;
export const roomCategory = (capacity: number): string => capacity === 1 ? 'Single occupancy' : capacity === 2 ? 'Double sharing' : capacity === 3 ? 'Triple sharing' : 'Multiple sharing';
export const roomCapacity = (value: unknown): number => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Error('Bed capacity must be a positive whole number.');
  return n;
};
