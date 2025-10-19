/***************************************************************
 * Record Extractor - Google Apps Script
 * Extracts specific records from JSON databases by archive ID
 * 
 * @author: Portfolio Project
 * @version: 1.0.0
 * @description: Searches and extracts records from JSON files by archive_id
 ***************************************************************/

/***************************************************************
 * CONFIGURATION - Update these values for your use case
 ***************************************************************/
const CONFIG = {
  // Example archive ID to search for (update with your target ID)
  TARGET_ARCHIVE_ID: "YOUR_ARCHIVE_ID_HERE",
  
  // Google Drive file ID containing the JSON database
  SOURCE_FILE_ID: "YOUR_SOURCE_FILE_ID_HERE",
  
  // Google Drive folder ID where extracted JSON will be saved
  TARGET_FOLDER_ID: "YOUR_TARGET_FOLDER_ID_HERE"
};

/**
 * Main function to export a record by archive ID
 * Uses default configuration values
 */
function exportRowByArchiveId() {
  return exportRowByArchiveIdAdvanced(
    CONFIG.TARGET_ARCHIVE_ID,
    CONFIG.SOURCE_FILE_ID,
    CONFIG.TARGET_FOLDER_ID
  );
      // Key "metadata.archive_id" is stored as a single key with dot
      if (item["metadata.archive_id"] === targetArchiveId) {
        rowToExport = item;
        break;
      }
    }
  }
  
  // If found, export to target folder
  if (rowToExport) {
    var targetFolder = DriveApp.getFolderById(targetFolderId);
    var exportFileName = "extracted_" + targetArchiveId + ".json";
    targetFolder.createFile(exportFileName, JSON.stringify(rowToExport, null, 2), MimeType.PLAIN_TEXT);
    Logger.log("File exported: " + exportFileName);
  } else {
    Logger.log("Record with archive ID " + targetArchiveId + " was not found.");
  }
}

/***************************************************************
 * ADVANCED FUNCTIONS
 ***************************************************************/
function exportRowByArchiveIdAdvanced(archiveId, sourceFileId, targetFolderId) {
  // Validate required parameters
  if (!archiveId || !sourceFileId || !targetFolderId) {
    Logger.log("❌ Error: All parameters are required (archiveId, sourceFileId, targetFolderId)");
    return null;
  }
  
  try {
    // Load source file
    var sourceFile = DriveApp.getFileById(sourceFileId);
    var content = sourceFile.getBlob().getDataAsString();
    var data = JSON.parse(content);
    
    // Search for item by archive_id
    var rowToExport = findItemByArchiveId(data, archiveId);
    
    if (rowToExport) {
      // Export to target folder
      var targetFolder = DriveApp.getFolderById(targetFolderId);
      var exportFileName = "extracted_" + archiveId + ".json";
      var timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      var fileNameWithTimestamp = "extracted_" + archiveId + "_" + timestamp + ".json";
      
      targetFolder.createFile(fileNameWithTimestamp, JSON.stringify(rowToExport, null, 2), MimeType.PLAIN_TEXT);
      Logger.log("✅ Exported file: " + fileNameWithTimestamp);
      return fileNameWithTimestamp;
    } else {
      Logger.log("❌ Record with archive ID " + archiveId + " was not found.");
      return null;
    }
  } catch (error) {
    Logger.log("❌ Export error: " + error.toString());
    return null;
  }
}

/***************************************************************
 * UTILITY FUNCTIONS
 ***************************************************************/
function findItemByArchiveId(data, archiveId) {
  if (data.items && Array.isArray(data.items)) {
    for (var i = 0; i < data.items.length; i++) {
      var item = data.items[i];
      // Kontrola různých možných umístění archive_id
      if (item["metadata.archive_id"] === archiveId || 
          (item.metadata && item.metadata.archive_id === archiveId) ||
          item.archive_id === archiveId) {
        return item;
      }
    }
  }
  return null;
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
      const file = files.next();
      file.setContent(fileContent);
    } else {
      folder.createFile(fileName, fileContent, MimeType.PLAIN_TEXT);
    }
  } catch (e) {
    Logger.log("Error saving JSON: " + e);
  }
}

/***************************************************************
 * BATCH EXPORT FUNCTIONS
 ***************************************************************/
function exportMultipleRowsByArchiveIds(archiveIds, sourceFileId, targetFolderId) {
  var results = [];
  
  for (var i = 0; i < archiveIds.length; i++) {
    var result = exportRowByArchiveIdAdvanced(archiveIds[i], sourceFileId, targetFolderId);
    results.push({
      archiveId: archiveIds[i],
      exported: result !== null,
      fileName: result
    });
  }
  
  Logger.log("📊 Export completed for " + archiveIds.length + " items:");
  results.forEach(function(result) {
    Logger.log("  - " + result.archiveId + ": " + (result.exported ? "✅" : "❌"));
  });
  
  return results;
}

/***************************************************************
 * USAGE EXAMPLES
 ***************************************************************

// Example 1: Use with default configuration
// exportRowByArchiveId();

// Example 2: Use with custom parameters
// exportRowByArchiveIdAdvanced(
//   "your-archive-id-here",
//   "your_source_file_id",
//   "your_target_folder_id"
// );

// Example 3: Export multiple records
// exportMultipleRowsByArchiveIds([
//   "archive-id-1",
//   "archive-id-2",
//   "archive-id-3"
// ]);

/***************************************************************
 * END OF SCRIPT
 ***************************************************************/