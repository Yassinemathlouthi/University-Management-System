const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create uploads directories if they don't exist
const teacherAbsencesDir = path.join(__dirname, '../uploads/teacher-absences');
const excuseDocumentsDir = path.join(__dirname, '../uploads/excuse-documents');

if (!fs.existsSync(teacherAbsencesDir)) {
  fs.mkdirSync(teacherAbsencesDir, { recursive: true });
}
if (!fs.existsSync(excuseDocumentsDir)) {
  fs.mkdirSync(excuseDocumentsDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // Determine destination based on the route
    const destination = req.path.includes('excuse') 
      ? excuseDocumentsDir 
      : teacherAbsencesDir;
    cb(null, destination);
  },
  filename: function (req, file, cb) {
    // Generate unique filename: timestamp-randomstring-originalname
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const nameWithoutExt = path.basename(file.originalname, ext);
    cb(null, `${nameWithoutExt}-${uniqueSuffix}${ext}`);
  }
});

// File filter - only allow PDF, JPG, PNG
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Type de fichier non autorisé. Seuls PDF, JPG et PNG sont acceptés.'), false);
  }
};

// Create multer upload middleware
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB limit
  }
});

module.exports = upload;
