/** Area plus city without repeating the city when the area already names it. */
export function placeLocation(area?: string | null, city?: string | null): string {
  const cleanArea = (area ?? '').trim();
  const cleanCity = (city ?? '').trim();
  if (!cleanArea) return cleanCity;
  if (!cleanCity) return cleanArea;
  return cleanArea.toLowerCase().includes(cleanCity.toLowerCase())
    ? cleanArea
    : `${cleanArea}, ${cleanCity}`;
}
