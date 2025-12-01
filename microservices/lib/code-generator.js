/**
 * Code Generator Service
 * Automatically generates unique codes for different entity types
 * with duplicate prevention and scope-aware logic
 */

const mysql = require('mysql2/promise');

class CodeGeneratorService {
  constructor(connection) {
    this.connection = connection;
  }

  /**
   * Generate unique code for Department
   * Format: Initials from name (2-4 chars) + optional counter
   * Examples: TI, GC, MECA, ELEC, TI2
   */
  async generateDepartmentCode(name) {
    // Extract initials from department name
    const words = name.trim().split(/\s+/);
    let baseCode = '';

    if (words.length === 1) {
      // Single word: take first 2-4 characters
      baseCode = words[0].substring(0, 4).toUpperCase();
    } else {
      // Multiple words: take first letter of each word
      baseCode = words
        .map(w => w[0])
        .join('')
        .toUpperCase()
        .substring(0, 4);
    }

    // Remove special characters and ensure valid format
    baseCode = baseCode.replace(/[^A-Z0-9]/g, '');

    // Ensure minimum length
    if (baseCode.length < 2) {
      baseCode = name.substring(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, '');
    }

    // Check for duplicates and add counter if needed
    let code = baseCode;
    let counter = 1;

    while (await this.codeExists('departments', code)) {
      counter++;
      code = `${baseCode}${counter}`;
      
      // Prevent infinite loops
      if (counter > 99) {
        throw new Error('Unable to generate unique department code');
      }
    }

    return code;
  }

  /**
   * Generate unique code for Program/Specialty
   * Format: Department prefix + specialty abbreviation
   * Examples: TI-DSI, TI-RSI, TC-MECA, GC-BAT
   */
  async generateProgramCode(departmentCode, name, isTroncCommun = false) {
    // For Tronc Commun, use TC- prefix
    if (isTroncCommun) {
      const abbrev = this.extractAbbreviation(name, 4);
      return `TC-${abbrev}`;
    }

    // For regular specialties, use department code prefix
    const abbrev = this.extractAbbreviation(name, 3);
    let code = `${departmentCode}-${abbrev}`;

    // Check for duplicates and modify if needed
    let counter = 1;
    while (await this.codeExists('programs', code)) {
      counter++;
      code = `${departmentCode}-${abbrev}${counter}`;
      
      if (counter > 99) {
        throw new Error('Unable to generate unique program code');
      }
    }

    return code;
  }

  /**
   * Generate unique code for Group
   * Format: Program code + Level ordinal + Section letter
   * Examples: DSI-L2-A, TC-MECA-L1-B, RSI-L3-C
   */
  async generateGroupCode(programCode, levelOrdinal, sectionLetter = 'A') {
    // Normalize section letter
    sectionLetter = sectionLetter.toUpperCase();
    
    // Build hierarchical code
    const code = `${programCode}-L${levelOrdinal}-${sectionLetter}`;

    // For groups, we check uniqueness within the program scope
    // This is handled by the composite unique constraint (program_id, code)
    return code;
  }

  /**
   * Generate unique code for Room/Salle
   * Format: Building + Floor + Room number
   * Examples: B1-201, A2-301, LAB-TI-01
   */
  async generateRoomCode(departmentId, building, floor, roomNumber) {
    // Normalize inputs
    building = building.toUpperCase().replace(/[^A-Z0-9]/g, '');
    floor = String(floor).replace(/[^A-Z0-9]/g, '');
    roomNumber = String(roomNumber).replace(/[^A-Z0-9]/g, '');

    let code = '';

    // Special handling for lab rooms
    if (building === 'LAB' || building.includes('LABO')) {
      code = `LAB-${roomNumber}`;
    } else {
      code = `${building}${floor}-${roomNumber}`;
    }

    // Check for duplicates within department scope
    let counter = 1;
    let finalCode = code;
    
    while (await this.codeExistsInDepartment('rooms', finalCode, departmentId)) {
      counter++;
      finalCode = `${code}-${counter}`;
      
      if (counter > 99) {
        throw new Error('Unable to generate unique room code');
      }
    }

    return finalCode;
  }

  /**
   * Generate unique code for Subject/Matière
   * Format: Department code + Subject abbreviation
   * Examples: TI-ALGO, MATH-CALC, PHYS-MEC
   */
  async generateSubjectCode(departmentCode, name) {
    // Extract meaningful abbreviation from subject name
    const abbrev = this.extractAbbreviation(name, 4);
    let code = `${departmentCode}-${abbrev}`;

    // Check for duplicates
    let counter = 1;
    while (await this.codeExists('subjects', code)) {
      counter++;
      code = `${departmentCode}-${abbrev}${counter}`;
      
      if (counter > 99) {
        throw new Error('Unable to generate unique subject code');
      }
    }

    return code;
  }

  /**
   * Extract abbreviation from name
   * Removes common words and takes first letters or substring
   */
  extractAbbreviation(name, maxLength = 4) {
    // Common words to ignore
    const stopWords = ['de', 'la', 'le', 'des', 'et', 'en', 'du', 'les', 'un', 'une'];
    
    // Split name into words
    const words = name
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(w => !stopWords.includes(w) && w.length > 1);

    let abbrev = '';

    if (words.length === 0) {
      // Fallback to first characters
      abbrev = name.substring(0, maxLength);
    } else if (words.length === 1) {
      // Single word: take first N characters
      abbrev = words[0].substring(0, maxLength);
    } else {
      // Multiple words: take first letter of each
      abbrev = words
        .map(w => w[0])
        .join('')
        .substring(0, maxLength);
      
      // If too short, add more characters from first word
      if (abbrev.length < 2 && words[0].length >= 2) {
        abbrev = words[0].substring(0, Math.min(maxLength, words[0].length));
      }
    }

    // Clean and uppercase
    return abbrev.toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  /**
   * Check if code exists in table (global scope)
   */
  async codeExists(tableName, code) {
    try {
      // Handle both query function and connection.execute
      if (typeof this.connection === 'function') {
        const rows = await this.connection(
          `SELECT id FROM ${tableName} WHERE code = ? LIMIT 1`,
          [code]
        );
        return rows.length > 0;
      } else {
        const [rows] = await this.connection.execute(
          `SELECT id FROM ${tableName} WHERE code = ? LIMIT 1`,
          [code]
        );
        return rows.length > 0;
      }
    } catch (error) {
      console.error(`Error checking code existence in ${tableName}:`, error);
      throw error;
    }
  }

  /**
   * Check if code exists within a department scope
   */
  async codeExistsInDepartment(tableName, code, departmentId) {
    try {
      if (typeof this.connection === 'function') {
        const rows = await this.connection(
          `SELECT id FROM ${tableName} WHERE code = ? AND department_id = ? LIMIT 1`,
          [code, departmentId]
        );
        return rows.length > 0;
      } else {
        const [rows] = await this.connection.execute(
          `SELECT id FROM ${tableName} WHERE code = ? AND department_id = ? LIMIT 1`,
          [code, departmentId]
        );
        return rows.length > 0;
      }
    } catch (error) {
      console.error(`Error checking code existence in ${tableName} for department:`, error);
      throw error;
    }
  }

  /**
   * Check if code exists within a program scope (for groups)
   */
  async codeExistsInProgram(code, programId) {
    try {
      if (typeof this.connection === 'function') {
        const rows = await this.connection(
          `SELECT id FROM groups_tbl WHERE code = ? AND program_id = ? LIMIT 1`,
          [code, programId]
        );
        return rows.length > 0;
      } else {
        const [rows] = await this.connection.execute(
          `SELECT id FROM groups_tbl WHERE code = ? AND program_id = ? LIMIT 1`,
          [code, programId]
        );
        return rows.length > 0;
      }
    } catch (error) {
      console.error('Error checking group code existence in program:', error);
      throw error;
    }
  }

  /**
   * Generate next available section letter for a group
   * Returns the next alphabetical letter (A, B, C, etc.)
   */
  async getNextSectionLetter(programId, levelId) {
    try {
      let groups;
      if (typeof this.connection === 'function') {
        groups = await this.connection(
          `SELECT code FROM groups_tbl 
           WHERE program_id = ? AND level_id = ? 
           ORDER BY code DESC`,
          [programId, levelId]
        );
      } else {
        [groups] = await this.connection.execute(
          `SELECT code FROM groups_tbl 
           WHERE program_id = ? AND level_id = ? 
           ORDER BY code DESC`,
          [programId, levelId]
        );
      }

      if (groups.length === 0) {
        return 'A';
      }

      // Extract section letters from existing codes (assumes format: XXX-LN-X)
      const sectionLetters = groups
        .map(g => {
          const match = g.code.match(/-([A-Z])$/);
          return match ? match[1] : null;
        })
        .filter(Boolean);

      if (sectionLetters.length === 0) {
        return 'A';
      }

      // Find highest letter and increment
      const highestLetter = sectionLetters.sort().pop();
      const nextCharCode = highestLetter.charCodeAt(0) + 1;

      // Handle wrap-around after Z
      if (nextCharCode > 90) {
        return 'AA';
      }

      return String.fromCharCode(nextCharCode);
    } catch (error) {
      console.error('Error getting next section letter:', error);
      return 'A';
    }
  }

  /**
   * Validate code format against pattern
   */
  validateCodeFormat(code, pattern = /^[A-Z0-9-]{2,20}$/) {
    return pattern.test(code);
  }

  /**
   * Sanitize code: uppercase and remove invalid characters
   */
  sanitizeCode(code) {
    return code
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .substring(0, 20);
  }
}

module.exports = CodeGeneratorService;
