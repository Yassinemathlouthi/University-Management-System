export function buildQueryParams(params = {}) {
  const entries = Object.entries(params).filter(([, value]) => {
    if (value === undefined || value === null) {
      return false;
    }
    if (typeof value === 'string') {
      return value.trim() !== '';
    }
    if (Array.isArray(value)) {
      return value.length > 0;
    }
    return true;
  });

  if (!entries.length) {
    return '';
  }

  const searchParams = new URLSearchParams();
  entries.forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null && `${item}`.trim() !== '') {
          searchParams.append(key, item);
        }
      });
    } else {
      searchParams.append(key, value);
    }
  });

  return searchParams.toString();
}
