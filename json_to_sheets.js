/***************************************************************
 * JSON to Sheets - Google Apps Script
 * Exports JSON data to Google Sheets
 * 
 * @author: Portfolio Project
 * @version: 1.0.0
 * @description: Converts JSON files to structured Google Sheets
 ***************************************************************/

/***************************************************************
 * CONFIGURATION - Update these values for your use case
 ***************************************************************/
const CONFIG = {
  // Google Drive folder ID containing the JSON database file
  JSON_DB_FOLDER_ID: "YOUR_FOLDER_ID_HERE",
  
  // Name of the JSON database file to export
  JSON_DB_FILE_NAME: "database.json",
  
  // Google Sheets ID where data will be exported
  SPREADSHEET_ID_EXPORT: "YOUR_SPREADSHEET_ID_HERE",
  
  // Sheet name for the exported data
  SHEET_NAME_EXPORT: "Data"
};

/***************************************************************
 * MAIN EXPORT FUNCTIONS
 ***************************************************************/
/**
 * Main export function - loads JSON database and writes to Google Sheets
 * @param {Object} customConfig - Optional custom configuration object
 */
function exportJsonDatabaseToSheet(customConfig = {}) {
  const config = { ...CONFIG, ...customConfig };
  
  // 1) Load JSON database from folder
  const jsonData = loadJsonFile(config.JSON_DB_FOLDER_ID, config.JSON_DB_FILE_NAME);
  if (!jsonData) {
    Logger.log("❌ JSON database could not be loaded.");
    return false;
  }
  
  // 2) Determine which data to export:
  //    If JSON is structured as { ..., items: [ ... ] }, export items
  //    Otherwise assume it's an array or single object
  let records = [];
  if (jsonData.items && Array.isArray(jsonData.items)) {
    records = jsonData.items;
  } else if (Array.isArray(jsonData)) {
    records = jsonData;
  } else if (typeof jsonData === "object") {
    records = [jsonData];
  } else {
    Logger.log("❌ JSON database has unsupported format.");
    return false;
  }
  
  // 3) Prepare data - flatten each record
  const flattenedRecords = records.map(record => flattenRecord(record));
  
  // 4) Write data to Google Sheets
  updateSheetFromJson(flattenedRecords, config.SPREADSHEET_ID_EXPORT, config.SHEET_NAME_EXPORT);
  Logger.log("✅ JSON database export to sheet completed successfully.");
  return true;
}

/**
 * Flattens a nested object into a flat structure
 * @param {Object} record - The record to flatten
 * @returns {Object} - Flattened record
 */
function flattenRecord(record) {
  const flat = {};
  for (let key in record) {
    if (record.hasOwnProperty(key)) {
      let value = record[key];
      if (typeof value === "object" && value !== null) {
        // Convert objects/arrays to JSON strings (can be made recursive if needed)
        flat[key] = JSON.stringify(value);
      } else {
        flat[key] = value;
      }
    }
  }
  return flat;
}

/**
 * Updates Google Sheet with JSON data
 * @param {Array} data - Array of flattened records
 * @param {string} spreadsheetId - Google Sheets ID
 * @param {string} sheetName - Sheet name to update
 */
function updateSheetFromJson(data, spreadsheetId, sheetName) {
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const sheet = ss.getSheetByName(sheetName);
  
  // Clear previous sheet content
  sheet.clearContents();
  
  if (data.length === 0) {
    Logger.log("⚠️ Data is empty.");
    return;
  }
  
  // Create header - combine all keys across records
  let headersSet = new Set();
  data.forEach(item => {
    Object.keys(item).forEach(key => headersSet.add(key));
  });
  const headers = Array.from(headersSet);
  
  // Prepare 2D array of rows for sheet writing
  const rows = data.map(item => {
    return headers.map(header => (header in item ? item[header] : ""));
  });
  
  // Write to sheet: first row = headers, subsequent rows = data
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

/***************************************************************
 * UTILITY FUNCTIONS
 ***************************************************************/
/**
 * Loads and parses JSON file from Google Drive
 * @param {string} folderId - Google Drive folder ID
 * @param {string} fileName - Name of the JSON file
 * @returns {Object|null} - Parsed JSON data or null if error
 */
function loadJsonFile(folderId, fileName) {
  try {
    const folder = DriveApp.getFolderById(folderId);
    const files = folder.getFilesByName(fileName);
    if (files.hasNext()) {
      const file = files.next();
      const content = file.getBlob().getDataAsString();
      return JSON.parse(content);
    }
    return null;
  } catch (e) {
    Logger.log("Error in loadJsonFile: " + e);
    return null;
  }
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
      let file = files.next();
      file.setContent(fileContent);
    } else {
      folder.createFile(fileName, fileContent, MimeType.PLAIN_TEXT);
    }
  } catch (e) {
    Logger.log("Error in saveJsonFile: " + e);
  }
}

/***************************************************************
 * USAGE EXAMPLES
 ***************************************************************

// Example 1: Use with default configuration
// exportJsonDatabaseToSheet();

// Example 2: Use with custom configuration
// exportJsonDatabaseToSheet({
//   JSON_DB_FOLDER_ID: "your_folder_id",
//   JSON_DB_FILE_NAME: "custom_database.json",
//   SPREADSHEET_ID_EXPORT: "your_spreadsheet_id",
//   SHEET_NAME_EXPORT: "CustomSheet"
// });

/***************************************************************
 * END OF SCRIPT
 ***************************************************************