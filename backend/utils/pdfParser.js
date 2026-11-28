const pdfParse = require('pdf-parse');

function parseMoneyToPaise(str) {
  if (!str) return 0;
  const cleaned = String(str).replace(/(?:₹|Rs\.?|INR|,|\s)/gi, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.round(num * 100);
}

function parseDateToISO(str) {
  if (!str) return '';
  const clean = str.trim();

  // DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY
  const dmy = clean.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD Mon YYYY (e.g., 15 Nov 2026)
  const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
  const dMonY = clean.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (dMonY && months[dMonY[2].toLowerCase()]) {
    return `${dMonY[3]}-${months[dMonY[2].toLowerCase()]}-${dMonY[1].padStart(2, '0')}`;
  }

  return '';
}

function isTextGarbledOrEmpty(text) {
  if (!text || text.trim().length < 40) return true;

  // Check ratio of printable ASCII/alphanumeric characters
  const nonWhitespace = text.replace(/\s+/g, '');
  const readable = nonWhitespace.replace(/[^a-zA-Z0-9.,:/\-₹()@#&]/g, '');
  const ratio = readable.length / (nonWhitespace.length || 1);
  if (ratio < 0.75) return true;

  // Must contain at least 2 recognizable PO keywords
  const lower = text.toLowerCase();
  const anchors = ['purchase order', 'po number', 'order no', 'vendor', 'total', 'qty', 'quantity', 'sku', 'date', 'amount'];
  const matches = anchors.filter((k) => lower.includes(k)).length;
  return matches < 2;
}

async function parsePOPdf(buffer) {
  const data = await pdfParse(buffer);
  const rawText = data.text || '';

  if (isTextGarbledOrEmpty(rawText)) {
    return {
      readable: false,
      extractionMethod: 'manual',
      message: 'This PDF appears to be scanned or has an unreadable text layer. Please enter the details manually.',
      extracted: null
    };
  }

  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);

 // 1. Header extraction (stops before "PO Date" / "Date" even if glued)
  const poNumMatch = rawText.match(/(?:PO\s*Number|Purchase\s*Order\s*No\.?|Order\s*No\.?|P\.?O\.?\s*#)\s*[:\-]?\s*([A-Z0-9\-\/]+?)(?=\s|PO\s*Date|Order\s*Date|Date|$)/i);
  const dateMatch = rawText.match(/(?:PO\s*Date|Order\s*Date|Date)\s*[:\-]?\s*(\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i);
  const vendorMatch = rawText.match(/Vendor(?:\s*Name)?\s*[:\-]?\s*([^\n]+)/i);
  const totalMatch = rawText.match(/(?:PO\s*TOTAL|Grand\s*Total|Total\s*Amount)\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+\.?\d*)/i);

  // 2. Line item extraction (works whether columns are spaced, glued, or wrapped across lines)
  const lineItems = [];
const itemRegex = /([A-Z]{2,5}-\d{2,5})\s*([^\n]+?)\s*(\d+)\s*(?:₹|Rs\.?|INR)\s*([\d,]+\.\d{2})\s*(?:₹|Rs\.?|INR)\s*([\d,]+\.\d{2})/g;

  let m;
  while ((m = itemRegex.exec(rawText)) !== null) {
    lineItems.push({
      sku: m[1].trim(),
      description: m[2].replace(/\s+/g, ' ').trim(),
      quantity: parseInt(m[3], 10),
      unitPricePaise: parseMoneyToPaise(m[4]),
      lineTotalPaise: parseMoneyToPaise(m[5])
    });
  }

  return {
    readable: true,
    extractionMethod: 'text_layer',
    extracted: {
      poNumber: poNumMatch ? poNumMatch[1].trim() : '',
      poDate: dateMatch ? parseDateToISO(dateMatch[1]) : '',
      vendorName: vendorMatch ? vendorMatch[1].trim() : '',
      documentTotalPaise: totalMatch ? parseMoneyToPaise(totalMatch[1]) : 0,
      lineItems
    }
  };
}

module.exports = { parsePOPdf };