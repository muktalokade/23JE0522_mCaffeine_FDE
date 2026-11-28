const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const BUCKET = process.env.SUPABASE_BUCKET || 'po-pdfs';

async function uploadPdfBuffer(buffer, originalName) {
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `pos/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, buffer, {
      contentType: 'application/pdf',
      upsert: false
    });

  if (error) throw new Error(`Storage upload failed: ${error.message}`);
  return filePath;
}

async function getSignedPdfUrl(filePath) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, 60); // 60-second signed URL

  if (error) throw new Error(`Could not generate PDF link: ${error.message}`);
  return data.signedUrl;
}

module.exports = { uploadPdfBuffer, getSignedPdfUrl };