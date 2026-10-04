export const getCompanyLocation = (): [number, number] => {
  const latStr = process.env.NEXT_PUBLIC_COMPANY_LAT;
  const lngStr = process.env.NEXT_PUBLIC_COMPANY_LNG;
  
  if (latStr && lngStr) {
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    if (!isNaN(lat) && !isNaN(lng)) {
      return [lat, lng];
    }
  }
  
  // Default fallback if env is missing
  console.warn("[WARNING] NEXT_PUBLIC_COMPANY_LAT or NEXT_PUBLIC_COMPANY_LNG is missing in .env. Falling back to default company location.");
  return [9.9786998, 105.1032723];
};

