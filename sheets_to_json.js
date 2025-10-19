/***************************************************************
 * Sheets to JSON - Google Apps Script
 * Exports Google Sheets data to JSON format
 * 
 * @author: Portfolio Project
 * @version: 1.0.0
 * @description: Converts Google Sheets to JSON with metadata
 ***************************************************************/

/***************************************************************
 * CONFIGURATION - Update these values for your use case
 ***************************************************************/
const CONFIG = {
  // Google Sheets ID containing source data
  SPREADSHEET_ID_IMPORT: "YOUR_SPREADSHEET_ID_HERE",

  // Sheet name with source data
  SHEET_NAME_IMPORT: "Data",

  // Google Drive folder ID where JSON database will be saved
  EXPORT_JSON_FOLDER_ID: "YOUR_FOLDER_ID_HERE",

  // Name of the exported JSON database file
  EXPORT_JSON_FILE_NAME: "aggregated_from_sheet.json",

  // Target application name for exported JSON
  TARGET_APP_NAME: "YOUR_APP_NAME_HERE"
};

/***************************************************************
 * MAIN EXPORT FUNCTIONS
 ***************************************************************/
/**
 * Main export function - converts Google Sheets data to JSON database
 * Uses default configuration values
 */
function exportSheetToJsonDatabase() {
  return exportSheetToJsonDatabaseAdvanced(
    CONFIG.SPREADSHEET_ID_IMPORT,
    CONFIG.SHEET_NAME_IMPORT,
    CONFIG.EXPORT_JSON_FOLDER_ID,
    CONFIG.EXPORT_JSON_FILE_NAME
  );
}

/**
 * Advanced export function with custom parameters
 * @param {string} spreadsheetId - Google Sheets ID
 * @param {string} sheetName - Sheet name to export
 * @param {string} folderId - Google Drive folder ID for output
 * @param {string} fileName - Output JSON file name
 * @returns {Object} - Export result with success status
 */
function exportSheetToJsonDatabaseAdvanced(spreadsheetId, sheetName, folderId, fileName) {
  // Validate required parameters
  if (!spreadsheetId || !sheetName || !folderId || !fileName) {
    Logger.log("❌ Error: All parameters are required (spreadsheetId, sheetName, folderId, fileName)");
    return { success: false, error: "Missing required parameters" };
  }

  try {
    // Load data from spreadsheet
    const ss = SpreadsheetApp.openById(spreadsheetId);
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error(`Sheet named "${sheetName}" was not found.`);
    }
    
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) {
      throw new Error("Insufficient data for export (missing data rows).");
    }
    
    // Process data
    const headers = data[0];
    const records = processSheetData(data, headers);
    
    // Create JSON database with metadata
    const jsonDatabase = createJsonDatabase(fileName, records, CONFIG.TARGET_APP_NAME, {
      source_spreadsheet: spreadsheetId,
      source_sheet: sheetName,
      total_rows: data.length - 1,
      total_columns: headers.length
    });
    
    // Save file
    saveJsonFile(folderId, fileName, jsonDatabase);
    
    Logger.log(`✅ Export completed: ${fileName} with ${records.length} items.`);
    return {
      success: true,
      fileName: fileName,
      recordCount: records.length
    };
    
  } catch (error) {
    Logger.log(`❌ Export error: ${error.toString()}`);
    return {
      success: false,
      error: error.toString()
    };
  }
}

/***************************************************************
 * UTILITY FUNCTIONS
 ***************************************************************/
/**
 * Processes sheet data into structured records
 * @param {Array} data - Raw sheet data
 * @param {Array} headers - Column headers
 * @returns {Array} - Processed records
 */
function processSheetData(data, headers) {
  let records = [];
  
  for (let i = 1; i < data.length; i++) {
    let row = data[i];
    let record = {};
    
    // Skip empty rows
    if (row.every(cell => cell === "" || cell === null || cell === undefined)) {
      continue;
    }
    
    for (let j = 0; j < headers.length; j++) {
      let header = headers[j];
      let value = row[j];
      
      // Process special data types
      if (value instanceof Date) {
        value = value.toISOString();
      } else if (typeof value === 'string' && value.trim() === '') {
        value = null;
      }
      
      record[header] = value;
    }
    
    // Add metadata for each record
    record._metadata = {
      row_number: i + 1,
      export_timestamp: new Date().toISOString()
    };
    
    records.push(record);
  }
  
  return records;
}

function createJsonDatabase(fileName, records, appName, additionalMetadata = {}) {
  return {
    file_name: fileName,
    version: "1.0.0",
    creation_date: new Date().toISOString(),
    for_app: appName,
    tags: ["sheet-export", "database"],
    metadata: {
      ...additionalMetadata,
      export_method: "Google Apps Script",
      record_count: records.length
    },
    items: records
  };
}

/**
 * Saves data as JSON file to Google Drive
 * @param {string} folderId - Google Drive folder ID
 * @param {string} fileName - Name of the JSON file
 * @param {Object} data - Data to save as JSON
 */
function saveJsonFile(folderId, fileName, data) {
  try {
    const folder = DriveApp.getFolderById(folderId);
    const files = folder.getFilesByName(fileName);
    let fileContent = JSON.stringify(data, null, 2);
    
    if (files.hasNext()) {
      // Update existing file
      let file = files.next();
      file.setContent(fileContent);
      Logger.log(`📝 Updated existing file: ${fileName}`);
    } else {
      // Create new file
      folder.createFile(fileName, fileContent, MimeType.PLAIN_TEXT);
      Logger.log(`📄 Created new file: ${fileName}`);
    }
  } catch (e) {
    Logger.log("❌ Error in saveJsonFile: " + e);
    throw e;
  }
}

/***************************************************************
 * BACKUP AND VERSION MANAGEMENT
 ***************************************************************/
/**
 * Exports sheet to JSON with automatic backup of existing file
 * @returns {Object} - Export result
 */
function exportSheetToJsonWithBackup() {
  // Create backup of existing file
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFileName = `backup_${timestamp}_${CONFIG.EXPORT_JSON_FILE_NAME}`;
  
  try {
    // Attempt to create backup
    const folder = DriveApp.getFolderById(CONFIG.EXPORT_JSON_FOLDER_ID);
    const files = folder.getFilesByName(CONFIG.EXPORT_JSON_FILE_NAME);
    
    if (files.hasNext()) {
      const existingFile = files.next();
      const backupContent = existingFile.getBlob().getDataAsString();
      folder.createFile(backupFileName, backupContent, MimeType.PLAIN_TEXT);
      Logger.log(`💾 Created backup: ${backupFileName}`);
    }
  } catch (e) {
    Logger.log(`⚠️ Failed to create backup: ${e}`);
  }
  
  // Continue with export
  return exportSheetToJsonDatabase();
}

/***************************************************************
 * USAGE EXAMPLES
 ***************************************************************

// Example 1: Use with default configuration
// exportSheetToJsonDatabase();

// Example 2: Use with custom parameters
// exportSheetToJsonDatabaseAdvanced(
//   "your_spreadsheet_id",
//   "CustomSheet",
//   "your_folder_id",
//   "custom_export.json"
// );

// Example 3: Export with automatic backup
// exportSheetToJsonWithBackup();

/***************************************************************
 * END OF SCRIPT
 ***************************************************************