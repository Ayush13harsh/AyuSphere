// Directory providers may return labels, placeholders or multiple numbers.
export function dialablePhone(value) {
    if (typeof value !== 'string' || !/^\+?[\d() .-]+$/.test(value.trim())) return null;
    const digits = value.trim().replace(/[() .-]/g, '');
    return /^\+?[1-9]\d{6,14}$/.test(digits) || /^0\d{7,11}$/.test(digits) ? digits : null;
}
