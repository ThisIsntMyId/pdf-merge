const express = require('express');
const fs = require('fs/promises'); // For reading file lists and merging
const fsSync = require('fs');      // 'archiver' works well with sync streams
const path = require('path');
const archiver = require('archiver'); // 📦 NEW: For zipping
const { PDFDocument } = require('pdf-lib'); // 📦 NEW: For PDF merging

const app = express();
const PORT = process.env.PORT || 3333;

const PDF_DIRECTORY = path.join(__dirname, 'documents');

// This serves files like index.html from a 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

/**
 * 1. Serve the PDF files statically (UNCHANGED)
 */
app.use('/files', express.static(PDF_DIRECTORY));

/**
 * 2. The API endpoint to list the files (UNCHANGED)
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
 * ----------------------------------------------------------------
 * 3. 📦 NEW: API endpoint to download all PDFs as a ZIP
 * ----------------------------------------------------------------
 */
app.get('/api/download-all', (req, res) => {
  const zipFileName = 'all-pdfs.zip';
  
  // Tell the browser this is a zip file to download
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${zipFileName}"`,
  });

  const archive = archiver('zip', {
    zlib: { level: 9 }, // Sets the compression level
  });

  // Handle errors
  archive.on('error', (err) => {
    throw err;
  });

  // Pipe the archive stream to the response
  archive.pipe(res);

  // Add all files from the PDF_DIRECTORY to the root of the zip
  archive.directory(PDF_DIRECTORY, false);

  // Finalize the archive (this sends the zip file)
  archive.finalize();
});

/**
 * ----------------------------------------------------------------
 * 4. 📦 NEW: API endpoint to merge all PDFs into one
 * ----------------------------------------------------------------
 */
app.get('/api/merge-all', async (req, res) => {
  try {
    const mergedPdf = await PDFDocument.create();
    const filenames = await fs.readdir(PDF_DIRECTORY);

    const pdfFilenames = filenames.filter(
      (f) => path.extname(f).toLowerCase() === '.pdf'
    );
    
    // Sort filenames alphabetically to ensure consistent merge order
    pdfFilenames.sort();

    for (const filename of pdfFilenames) {
      const pdfPath = path.join(PDF_DIRECTORY, filename);
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      
      // Copy all pages from the current doc to the merged doc
      const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const mergedPdfBytes = await mergedPdf.save();

    // Tell the browser this is a PDF to display inline
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Length': mergedPdfBytes.length,
      'Content-Disposition': 'inline; filename="merged-all.pdf"',
    });
    
    // Send the merged PDF bytes
    res.end(Buffer.from(mergedPdfBytes));

  } catch (error) {
    console.error('Error merging PDFs:', error);
    res.status(500).json({ error: 'Failed to merge PDFs.' });
  }
});

/**
 * 5. Start the server (UNCHANGED)
 */
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});