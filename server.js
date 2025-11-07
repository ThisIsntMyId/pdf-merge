const express = require('express');
const fs = require('fs/promises'); // For reading file lists and merging
const fsSync = require('fs');      // 'archiver' works well with sync streams
const path = require('path');
const archiver = require('archiver');
const { PDFDocument } = require('pdf-lib');

const app = express();
const PORT = process.env.PORT || 3333; // Kept your port

const PDF_DIRECTORY = path.join(__dirname, 'documents'); // Kept your folder

// This serves files like index.html from a 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

/**
 * 1. Serve the PDF files statically
 */
app.use('/files', express.static(PDF_DIRECTORY));

/**
 * 2. The API endpoint to list the files
 */
app.get('/api/files', async (req, res) => {
  try {
    const filenames = await fs.readdir(PDF_DIRECTORY);
    const pdfFiles = [];

    for (const filename of filenames) {
      if (path.extname(filename).toLowerCase() === '.pdf') {
        const filePath = path.join(PDF_DIRECTORY, filename);
        const stats = await fs.stat(filePath);
        pdfFiles.push({
          name: filename,
          type: 'pdf',
          path: `/files/${filename}`,
          size_bytes: stats.size,
          last_modified: stats.mtime,
        });
      }
    }
    res.json(pdfFiles);
  } catch (error) {
    console.error('Error scanning PDF directory:', error);
    res.status(500).json({ error: 'Failed to retrieve file list.' });
  }
});

/**
 * 3. API endpoint to download ALL PDFs as a ZIP (Original)
 */
app.get('/api/download-all', (req, res) => {
  // ... (Your original /api/download-all code is unchanged)
  const zipFileName = 'all-pdfs.zip';
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${zipFileName}"`,
  });
  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err) => { throw err; });
  archive.pipe(res);
  archive.directory(PDF_DIRECTORY, false);
  archive.finalize();
});

/**
 * 4. API endpoint to merge ALL PDFs into one (Original)
 */
app.get('/api/merge-all', async (req, res) => {
  // ... (Your original /api/merge-all code is unchanged)
  try {
    const mergedPdf = await PDFDocument.create();
    const filenames = await fs.readdir(PDF_DIRECTORY);
    const pdfFilenames = filenames.filter(
      (f) => path.extname(f).toLowerCase() === '.pdf'
    );
    pdfFilenames.sort();
    for (const filename of pdfFilenames) {
      const pdfPath = path.join(PDF_DIRECTORY, filename);
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }
    const mergedPdfBytes = await mergedPdf.save();
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Length': mergedPdfBytes.length,
      'Content-Disposition': 'inline; filename="merged-all.pdf"',
    });
    res.end(Buffer.from(mergedPdfBytes));
  } catch (error) {
    console.error('Error merging PDFs:', error);
    res.status(500).json({ error: 'Failed to merge PDFs.' });
  }
});

// --- 📦 NEW HELPER FUNCTION FOR SECURITY ---
/**
 * Sanitizes and validates a list of filenames.
 * Prevents path traversal attacks (e.g., "../secrets.txt").
 * @param {string[]} filenames - An array of filenames from req.query
 * @returns {string[]} A clean, safe array of filenames
 */
function sanitizeFilenames(filenames) {
  if (!Array.isArray(filenames)) {
    filenames = [filenames]; // Ensure it's an array
  }
  
  const cleanFiles = [];
  for (const file of filenames) {
    // 1. Normalize the path (resolves "..")
    // 2. Get the base filename
    const baseFile = path.basename(file);
    
    // 3. Check if it's still the same name (prevents "..")
    // 4. Check it's a PDF
    if (baseFile === file && path.extname(baseFile).toLowerCase() === '.pdf') {
      cleanFiles.push(baseFile);
    }
  }
  return cleanFiles;
}

/**
 * ----------------------------------------------------------------
 * 5. 📦 NEW: API endpoint to download SELECTED PDFs as a ZIP
 * ----------------------------------------------------------------
 */
app.get('/api/download-selected', (req, res) => {
  const { files } = req.query;
  if (!files || files.length === 0) {
    return res.status(400).json({ error: 'No files selected.' });
  }

  const safeFiles = sanitizeFilenames(files);
  if (safeFiles.length === 0) {
    return res.status(400).json({ error: 'No valid files selected.' });
  }

  const zipFileName = 'selected-pdfs.zip';
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${zipFileName}"`,
  });

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err) => { res.status(500).send({ error: err.message }); });
  archive.pipe(res);

  // Loop through the safe file list and add each one to the zip
  for (const filename of safeFiles) {
    const filePath = path.join(PDF_DIRECTORY, filename);
    archive.file(filePath, { name: filename }); // Adds file from path with its original name
  }

  archive.finalize();
});

/**
 * ----------------------------------------------------------------
 * 6. 📦 NEW: API endpoint to merge SELECTED PDFs into one
 * ----------------------------------------------------------------
 */
app.get('/api/merge-selected', async (req, res) => {
  try {
    const { files } = req.query;
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No files selected.' });
    }

    const safeFiles = sanitizeFilenames(files);
    if (safeFiles.length === 0) {
      return res.status(400).json({ error: 'No valid files selected.' });
    }

    const mergedPdf = await PDFDocument.create();
    safeFiles.sort(); // Sort for consistent merge order

    for (const filename of safeFiles) {
      const pdfPath = path.join(PDF_DIRECTORY, filename);
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const mergedPdfBytes = await mergedPdf.save();
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Length': mergedPdfBytes.length,
      'Content-Disposition': 'inline; filename="merged-selected.pdf"',
    });
    res.end(Buffer.from(mergedPdfBytes));

  } catch (error) {
    console.error('Error merging selected PDFs:', error);
    res.status(500).json({ error: 'Failed to merge selected PDFs.' });
  }
});


/**
 * 7. Start the server (Renumbered)
 */
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});