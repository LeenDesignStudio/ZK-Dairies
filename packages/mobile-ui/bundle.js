function appVariant(value) {
  if (value === 'production' || value === 'staging') {
    return value;
  }
  return 'development';
}

function bundleId(kind, variant) {
  const base = kind === 'customer' ? 'pk.zkpremier.customer' : 'pk.zkpremier.rider';
  if (variant === 'production') {
    return base;
  }
  if (variant === 'staging') {
    return `${base}.staging`;
  }
  return `${base}.dev`;
}

module.exports = { appVariant, bundleId };
