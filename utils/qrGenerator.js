const QRCode = require('qrcode');

// Generate QR Code
const generateQRDataURL = async (data) => {
    try {
        const qrDataURL = await QRCode.toDataURL(JSON.stringify(data), {
            errorCorrectionLevel: 'M',
            type: 'image/png',
            width: 300
        });
        return qrDataURL;
    } catch (error) {
        console.error('QR Generation Error:', error);
        throw new Error('Failed to generate QR code');
    }
};

module.exports = { generateQRDataURL };