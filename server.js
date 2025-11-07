const express = require('express');
const fs = require('fs/promises'); // <-- CORRECTED
const path = require('path');       // <-- CORRECTED

const app = express();
const PORT = process.env.PORT || 3333;

// The folder where your PDFs are stored.
// path.join(__dirname, 'pdfs') creates an absolute path to a 'pdfs' folder
// in the same directory as your server.js file.
const PDF_DIRECTORY = path.join(__dirname, 'documents');

/**
 * ----------------------------------------------------------------
 * 1. Serve the PDF files statically
 * ----------------------------------------------------------------
 * This is crucial. It makes the 'pdfs' folder accessible via a URL.
 * A request to 'http://localhost:3000/files/sample.pdf'
 * will serve the file from './pdfs/sample.pdf'.
 */
app.use('/files', express.static(PDF_DIRECTORY));

app.use(express.static(path.join(__dirname, 'public')));

/**
 * ----------------------------------------------------------------
 * 2. The API endpoint to list the files
 * ----------------------------------------------------------------
 * This endpoint scans the PDF_DIRECTORY, builds the JSON array,
 * and sends it as a response.
 */
app.get('/api/files', async (req, res) => {
  try {
    // Read all filenames from the directory
    const filenames = await fs.readdir(PDF_DIRECTORY);

    const pdfFiles = [];

    // Loop through each file and get its details
    for (const filename of filenames) {
      // We only care about .pdf files
      if (path.extname(filename).toLowerCase() === '.pdf') {
        const filePath = path.join(PDF_DIRECTORY, filename);
        const stats = await fs.stat(filePath);

        // Build the JSON object for this file
        pdfFiles.push({
          name: filename,
          type: 'pdf',
          // This is the *URL path* your client will use,
          // thanks to express.static above.
          path: `/files/${filename}`,
          size_bytes: stats.size,
          last_modified: stats.mtime,
        });
      }
    }

    // Send the JSON response
    res.json(pdfFiles);
  } catch (error) {
    console.error('Error scanning PDF directory:', error);
    res.status(500).json({ error: 'Failed to retrieve file list.' });
  }
});

/**
 * ----------------------------------------------------------------
 * 3. Start the server
 * ----------------------------------------------------------------
 */
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  console.log(`PDFs are served from: ${PDF_DIRECTORY}`);
  console.log(`API endpoint available at: http://localhost:${PORT}/api/files`);
});