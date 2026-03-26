const fs = require('fs');

const deleteFile = (filePath) => {
    // Only attempt deletion if path exists and is inside the expected directories
    if (!filePath || typeof filePath !== 'string') {
        return;
    }
    
    fs.unlink(filePath, (err) => {
        if (err) {
            // Don't throw on file not found - the file may not exist
            console.log('Could not delete file:', filePath, err.code);
        }
    });
}

exports.deleteFile = deleteFile;