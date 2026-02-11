// Generate unique booking code
const generateBookingCode = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `MELA-${timestamp}-${random}`;
};

// Generate SOS code
const generateSOSCode = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 4).toUpperCase();
    return `SOS-${timestamp}-${random}`;
};

// Generate Lost Person code
const generateLostPersonCode = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 4).toUpperCase();
    return `LOST-${timestamp}-${random}`;
};

// Calculate crowd level
const calculateCrowdLevel = (currentCount, maxCapacity) => {
    const percentage = (currentCount / maxCapacity) * 100;
    
    if (percentage >= 90) return 'CRITICAL';
    if (percentage >= 70) return 'HIGH';
    if (percentage >= 40) return 'MEDIUM';
    return 'LOW';
};

module.exports = {
    generateBookingCode,
    generateSOSCode,
    generateLostPersonCode,
    calculateCrowdLevel
};