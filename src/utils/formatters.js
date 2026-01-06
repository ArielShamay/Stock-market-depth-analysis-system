/**
 * Format number as currency (USD)
 */
export function formatCurrency(value, compact = false) {
    if (value === null || value === undefined) return 'N/A';

    const num = Number(value);
    if (isNaN(num)) return 'N/A';

    if (compact) {
        if (Math.abs(num) >= 1e12) {
            return `$${(num / 1e12).toFixed(2)}T`;
        }
        if (Math.abs(num) >= 1e9) {
            return `$${(num / 1e9).toFixed(2)}B`;
        }
        if (Math.abs(num) >= 1e6) {
            return `$${(num / 1e6).toFixed(2)}M`;
        }
        if (Math.abs(num) >= 1e3) {
            return `$${(num / 1e3).toFixed(2)}K`;
        }
    }

    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    }).format(num);
}

/**
 * Format number as percentage
 */
export function formatPercent(value, decimalPlaces = 2) {
    if (value === null || value === undefined) return 'N/A';

    const num = Number(value);
    if (isNaN(num)) return 'N/A';

    // If the value is already a ratio (like 0.25 for 25%), multiply by 100
    const percent = Math.abs(num) < 1 ? num * 100 : num;

    return `${percent >= 0 ? '+' : ''}${percent.toFixed(decimalPlaces)}%`;
}

/**
 * Format large number with abbreviation
 */
export function formatNumber(value, decimalPlaces = 2) {
    if (value === null || value === undefined) return 'N/A';

    const num = Number(value);
    if (isNaN(num)) return 'N/A';

    if (Math.abs(num) >= 1e12) {
        return `${(num / 1e12).toFixed(decimalPlaces)}T`;
    }
    if (Math.abs(num) >= 1e9) {
        return `${(num / 1e9).toFixed(decimalPlaces)}B`;
    }
    if (Math.abs(num) >= 1e6) {
        return `${(num / 1e6).toFixed(decimalPlaces)}M`;
    }
    if (Math.abs(num) >= 1e3) {
        return `${(num / 1e3).toFixed(decimalPlaces)}K`;
    }

    return num.toFixed(decimalPlaces);
}

/**
 * Format date for display
 */
export function formatDate(dateString) {
    if (!dateString) return 'N/A';

    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;

    return new Intl.DateTimeFormat('he-IL', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    }).format(date);
}

/**
 * Format fiscal period label for charts
 */
export function formatPeriodLabel(dateString, period = 'annual') {
    if (!dateString) return '';

    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;

    if (period === 'quarter') {
        const quarter = Math.ceil((date.getMonth() + 1) / 3);
        return `Q${quarter} ${date.getFullYear()}`;
    }

    return date.getFullYear().toString();
}

/**
 * Get color based on value (positive = green, negative = red)
 */
export function getValueColor(value) {
    if (value === null || value === undefined) return '';
    const num = Number(value);
    if (isNaN(num)) return '';
    return num >= 0 ? 'positive' : 'negative';
}

/**
 * Calculate percentage change between two values
 */
export function calculateChange(current, previous) {
    if (!current || !previous) return null;
    return ((current - previous) / Math.abs(previous)) * 100;
}
