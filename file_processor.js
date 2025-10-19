/***************************************************************
 * File Processor - Google Apps Script
 * Automatic processor for files from any folder
 * 
 * @author: Portfolio Project
 * @version: 1.0.0
 * @description: Processes files from specified folder and stores in database
 ***************************************************************/

/***************************************************************
 * CONFIGURATION - Update these values for your use case
 ***************************************************************/
const CONFIG = {
  // Google Drive folder ID where incoming files are stored
  INBOX_FOLDER_ID: "YOUR_INBOX_FOLDER_ID_HERE",
  
  // Google Sheets ID for database and logging
  SPREADSHEET_ID: "YOUR_SPREADSHEET_ID_HERE",
  
  // Sheet name for database records
  INBOX_SHEET_NAME: "Data",
  
  // Sheet name for logging
  LOG_SHEET_NAME: "Log"
};

/***************************************************************
 * MAIN FUNCTIONS - doGet() and scanInbox()
 ***************************************************************/
function doGet(e) {
  scanInbox();
  return ContentService.createTextOutput("OK");
}

/**
 * Scans all files in INBOX, processes them (creates or updates records)
 * and then deletes the file.
 */
function scanInbox() {
  logToSheet([
    ["INFO", "ScanInbox", "Starting INBOX folder scan."]
  ]);
  
  const inboxFolder = DriveApp.getFolderById(CONFIG.INBOX_FOLDER_ID);
  const files = inboxFolder.getFiles();
  let count = 0;
  let logRows = [];
  
  while (files.hasNext()) {
    let file = files.next();
    let fileName = file.getName();
    
    try {
      let record = processFile(file);
      updateOrAppendRecordToSheet(record, CONFIG.SPREADSHEET_ID, CONFIG.INBOX_SHEET_NAME);
      
      // Delete processed file (you can change this to move to archive)
      file.setTrashed(true);
      
      count++;
      logRows.push(["INFO", "ScanInbox", `Processed file: ${fileName} -> DB updated, file deleted.`]);
    } catch(e) {
      logRows.push(["ERROR", "ScanInbox", `Error with file ${fileName}: ${e}`]);
    }
  }
  
  if (logRows.length > 0) {
    logToSheet(logRows);
  }
  
  logToSheet([
    ["INFO", "ScanInbox", `Completed. Processed ${count} files.`]
  ]);
}

/***************************************************************
 * FILE PROCESSING FUNCTIONS
 ***************************************************************/
/**
 * Processes a file - loads content, tries to parse as JSON,
 * and if it fails or doesn't have our structure, creates a unified record.
 * @param {File} file - Google Drive file to process
 * @returns {Object} - Processed record
 */
function processFile(file) {
  let fileName = file.getName();
  let contentStr = file.getBlob().getDataAsString();
  let record;
  
  try {
    let parsed = JSON.parse(contentStr);
    if (isOurStructure(parsed)) {
      record = parsed;
      if (!record.metadata.archive_id) {
        record.metadata.archive_id = generateArchiveId();
      }
    } else {
      record = createUnifiedRecord(file);
    }
  } catch (err) {
    record = createUnifiedRecord(file);
  }
  
  return record;
}

/**
 * Checks if object has the required keys of our unified structure
 * @param {Object} obj - Object to check
 * @returns {boolean} - True if object has our structure
 */
function isOurStructure(obj) {
  if (typeof obj !== "object" || !obj) return false;
  
  const requiredTopLevelKeys = [
    "file_name",
    "version",
    "creation_date",
    "for_app",
    "tags",
    "metadata",
    "content",
    "search_keys"
  ];
  
  for (let key of requiredTopLevelKeys) {
    if (!obj.hasOwnProperty(key)) {
      return false;
    }
  }
  
  if (!obj.metadata) return false;
  
  return true;
}

/**
 * Creates a unified record and generates archive_id
 * @param {File} driveFile - Google Drive file
 * @returns {Object} - Unified record
 */
function createUnifiedRecord(driveFile) {
  const fileName = driveFile.getName();
  const mimeType = driveFile.getMimeType();
  
  let extension = "";
  let dotIndex = fileName.lastIndexOf(".");
  if (dotIndex > -1) {
    extension = fileName.substring(dotIndex + 1).toLowerCase();
  }
  
  let contentStr = getFileContent(driveFile, extension, mimeType);
  
  let record = {
    file_name: fileName,
    version: "1.0.0",
    creation_date: new Date().toISOString(),
    for_app: "inbox-scan",
    tags: [extension],
    metadata: {
      archive_id: generateArchiveId(),
      mimetype: mimeType,
      size_bytes: driveFile.getSize(),
      last_modified: new Date(driveFile.getLastUpdated()).toISOString(),
      file_id: driveFile.getId(),
      owner_email: driveFile.getOwner() ? driveFile.getOwner().getEmail() : "unknown"
    },
    content: contentStr,
    search_keys: {
      embedding_vector: [],
      keywords: [],
      ranking_score: 1.0
    }
  };
  
  return record;
}

/**
 * Generates unique archive_id using Utilities.getUuid()
 * @returns {string} - Unique archive ID
 */
function generateArchiveId() {
  return Utilities.getUuid(); 
}

/**
 * Loads file content based on its type. Supports text, JSON, Google Docs and PDF.
 * @param {File} driveFile - Google Drive file
 * @param {string} extension - File extension
 * @param {string} mimeType - File MIME type
 * @returns {string} - File content as string
 */
function getFileContent(driveFile, extension, mimeType) {
  let contentStr = "";
  
  if (mimeType.startsWith("text/")) {
    contentStr = driveFile.getBlob().getDataAsString();
  } else if (["gs", "js", "py", "json"].includes(extension)) {
    contentStr = driveFile.getBlob().getDataAsString();
  } else if (mimeType === "application/vnd.google-apps.document") {
    contentStr = exportGoogleDocAsText(driveFile.getId());
  } else if (mimeType === "application/pdf") {
    contentStr = convertPdfToDocAndExtractText(driveFile);
  }
  
  return contentStr;
}

/**
 * Converts PDF to Google Docs and then extracts text
 * Requires enabled Drive API (Advanced Services)
 * @param {File} pdfFile - PDF file to convert
 * @returns {string} - Extracted text content
 */
function convertPdfToDocAndExtractText(pdfFile) {
  try {
    const folderId = pdfFile.getParents().next().getId();
    const resource = {
      title: pdfFile.getName(),
      mimeType: "application/vnd.google-apps.document",
      parents: [{ id: folderId }]
    };
    const googleDocFile = Drive.Files.copy(resource, pdfFile.getId());
    let text = exportGoogleDocAsText(googleDocFile.id);
    // If you don't want to keep the converted file, you can delete it:
    // Drive.Files.remove(googleDocFile.id);
    return text;
  } catch(e) {
    Logger.log("PDF -> Google Doc conversion error: " + e);
    return "";
  }
}

/**
 * Exports Google Docs document as text/plain
 * @param {string} fileId - Google Docs file ID
 * @returns {string} - Document text content
 */
function exportGoogleDocAsText(fileId) {
  const url = "https://www.googleapis.com/drive/v3/files/" + fileId + "/export?mimeType=text/plain";
  const token = ScriptApp.getOAuthToken();
  const response = UrlFetchApp.fetch(url, {
    headers: { "Authorization": "Bearer " + token },
    muteHttpExceptions: true
  });
  
  if (response.getResponseCode() === 200) {
    return response.getContentText();
  } else {
    Logger.log("Google Doc export error: " + response.getResponseCode());
    return "";
  }
}

/***************************************************************
 * UTILITY FUNCTIONS
 ***************************************************************/
/**
 * Flattens nested object into one-dimensional with dot-separated keys
 * @param {Object} obj - Object to flatten
 * @param {string} prefix - Key prefix
 * @returns {Object} - Flattened object
 */
function flattenRecord(obj, prefix) {
  var result = {};
  prefix = prefix || "";
  for (var key in obj) {
    if (!obj.hasOwnProperty(key)) continue;
    var value = obj[key];
    var newKey = prefix ? prefix + "." + key : key;
    if (value !== null && typeof value === "object") {
      if (Array.isArray(value)) {
        result[newKey] = JSON.stringify(value);
      } else {
        Object.assign(result, flattenRecord(value, newKey));
      }
    } else {
      result[newKey] = value;
    }
  }
  return result;
}

/**
 * Uses flattenRecord to write record to sheet as primitive values
 * @param {Object} record - Record to write
 * @param {string} spreadsheetId - Google Sheets ID
 * @param {string} sheetName - Sheet name
 */
function updateOrAppendRecordToSheet(record, spreadsheetId, sheetName) {
  var flatRecord = flattenRecord(record);

  const ss = SpreadsheetApp.openById(spreadsheetId);
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    Logger.log('Sheet "' + sheetName + '" not found. Creating new sheet.');
    sheet = ss.insertSheet(sheetName);
  }
  
  prepareHeadersIfEmptySheet(sheet, flatRecord);
  
  let data = sheet.getDataRange().getValues();
  let headers = data[0];
  
  const archiveIdHeader = "metadata.archive_id";
  let archiveIdIndex = headers.indexOf(archiveIdHeader);
  if (archiveIdIndex === -1) {
    headers.push(archiveIdHeader);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    data = sheet.getDataRange().getValues();
    headers = data[0];
    archiveIdIndex = headers.indexOf(archiveIdHeader);
  }
  
  let recordArchiveId = flatRecord[archiveIdHeader];
  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    let row = data[i];
    if (row[archiveIdIndex] == recordArchiveId) {
      rowIndex = i + 1;
      break;
    }
  }
  
  let newRow = [];
  for (let i = 0; i < headers.length; i++) {
    let header = headers[i];
    newRow.push(flatRecord[header] !== undefined ? flatRecord[header] : "");
  }
  
  if (rowIndex === -1) {
    sheet.appendRow(newRow);
  } else {
    sheet.getRange(rowIndex, 1, 1, newRow.length).setValues([newRow]);
  }
}

/**
 * If sheet is empty, inserts header based on keys from flatRecord
 * @param {Sheet} sheet - Google Sheets sheet
 * @param {Object} flatRecord - Flattened record
 */
function prepareHeadersIfEmptySheet(sheet, flatRecord) {
  // If sheet is completely empty, insert header
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(Object.keys(flatRecord));
  }
}

/**
 * Writes log records to LOG_SHEET_NAME sheet
 * @param {Array} logRows - Array of log entries
 */
function logToSheet(logRows) {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let sheet = ss.getSheetByName(CONFIG.LOG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.LOG_SHEET_NAME);
    sheet.appendRow(["Time", "Level", "Function", "Message"]);
  }
  const timestamp = new Date().toISOString();
  
  logRows.forEach(function(row) { 
    row.unshift(timestamp);
  });
  
  sheet.getRange(sheet.getLastRow() + 1, 1, logRows.length, logRows[0].length).setValues(logRows);
}

/***************************************************************
 * TRIGGER MANAGEMENT FUNCTIONS
 ***************************************************************/
/**
 * Sets up automatic trigger for inbox scanning
 */
function setInboxTriggerManual() {
  ScriptApp.newTrigger("scanInbox").timeBased().everyMinutes(10).create();
  logToSheet([
    ["INFO", "Trigger", "✅ Set automatic trigger for scanInbox (every 10 minutes)."]
  ]);
}

/**
 * Removes inbox scanning triggers
 */
function removeInboxTrigger() {
  const allTriggers = ScriptApp.getProjectTriggers();
  let removed = 0;
  allTriggers.forEach(function(tr) {
    if (tr.getHandlerFunction() === "scanInbox") {
      ScriptApp.deleteTrigger(tr);
      removed++;
    }
  });
  
  logToSheet([
    ["INFO", "Trigger", `🗑️ Removed ${removed} triggers for scanInbox.`]
  ]);
}

/***************************************************************
 * MONITORING AND MANAGEMENT FUNCTIONS
 ***************************************************************/

/**
 * Shows statistics of processed files
 */
function showInboxStats() {
  try {
    const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    const dataSheet = ss.getSheetByName(CONFIG.INBOX_SHEET_NAME);
    
    if (dataSheet && dataSheet.getLastRow() > 1) {
      const recordCount = dataSheet.getLastRow() - 1; // minus header
      Logger.log(`📊 INBOX processor statistics:`);
      Logger.log(`   Total processed files: ${recordCount}`);
      
      // Try to find most common file types
      const data = dataSheet.getDataRange().getValues();
      const headers = data[0];
      const tagsIndex = headers.indexOf("tags");
      
      if (tagsIndex !== -1) {
        const tagStats = {};
        for (let i = 1; i < data.length; i++) {
          const tags = data[i][tagsIndex];
          if (tags) {
            const parsedTags = JSON.parse(tags || "[]");
            parsedTags.forEach(tag => {
              tagStats[tag] = (tagStats[tag] || 0) + 1;
            });
          }
        }
        
        Logger.log(`   Most common file types:`);
        Object.entries(tagStats)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .forEach(([tag, count]) => {
            Logger.log(`     ${tag}: ${count}x`);
          });
      }
    } else {
      Logger.log(`📊 INBOX processor: No processed files yet`);
    }
  } catch (e) {
    Logger.log(`❌ Error loading statistics: ${e}`);
  }
}

/**
 * Test function for processing specific file
 * @param {string} fileId - Google Drive file ID to test
 * @returns {Object|null} - Processed record or null if error
 */
function testProcessFile(fileId) {
  try {
    const file = DriveApp.getFileById(fileId);
    const record = processFile(file);
    
    Logger.log(`🧪 Test file processing: ${file.getName()}`);
    Logger.log(`   Archive ID: ${record.metadata.archive_id}`);
    Logger.log(`   Content length: ${record.content.length} characters`);
    Logger.log(`   Tags: ${JSON.stringify(record.tags)}`);
    
    return record;
  } catch (e) {
    Logger.log(`❌ Processing test error: ${e}`);
    return null;
  }
}

/**
 * Clears inbox (deletes all files) - use with caution!
 */
function clearInbox() {
  const inboxFolder = DriveApp.getFolderById(CONFIG.INBOX_FOLDER_ID);
  const files = inboxFolder.getFiles();
  let count = 0;
  
  while (files.hasNext()) {
    const file = files.next();
    file.setTrashed(true);
    count++;
  }
  
  logToSheet([
    ["WARNING", "ClearInbox", `🗑️ Deleted ${count} files from INBOX folder.`]
  ]);
  
  Logger.log(`⚠️ Deleted ${count} files from INBOX folder`);
}

/***************************************************************
 * USAGE EXAMPLES
 ***************************************************************

// Example 1: Manual inbox scan
// scanInbox();

// Example 2: Set up automatic scanning (every 10 minutes)
// setInboxTriggerManual();

// Example 3: Test processing a specific file
// testProcessFile("your_file_id_here");

// Example 4: View processing statistics
// showInboxStats();

// Example 5: Remove automatic triggers
// removeInboxTrigger();

/***************************************************************
 * END OF SCRIPT
 ***************************************************************