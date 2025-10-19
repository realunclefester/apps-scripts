/***************************************************************
 * Drive Scanner - Google Apps Script
 * BFS scanner for Google Drive folders and files
 * 
 * @author: Portfolio Project
 * @version: 1.0.0
 * @description: Breadth-first search scanner for Google Drive systems
 ***************************************************************/

/***************************************************************
 * CONFIGURATION - Update these values for your use case
 ***************************************************************/
const CONFIG = {
  // Google Sheets ID for logging
  SPREADSHEET_ID: "YOUR_SPREADSHEET_ID_HERE",
  
  // Google Drive folder ID for storing checkpoint.json
  CHECKPOINT_FOLDER_ID: "YOUR_CHECKPOINT_FOLDER_ID_HERE",
  
  // Google Drive folder ID for storing finalData.json
  FINAL_JSON_FOLDER_ID: "YOUR_FINAL_JSON_FOLDER_ID_HERE",
  
  // Checkpoint file name
  CHECKPOINT_FILE_NAME: "checkpoint.json",
  
  // Final data file name
  FINAL_DATA_FILE_NAME: "finalData.json",
  
  // Drive IDs to exclude from processing
  EXCLUDED_DRIVE_IDS: [
    "drive_id_1_to_exclude",
    "drive_id_2_to_exclude",
    "drive_id_3_to_exclude"
  ],
  
  // How many folders from queue (per drive) to process in one run
  FOLDERS_PER_RUN: 10
};

/***************************************************************
 * ORCHESTRATION FUNCTIONS
 ***************************************************************/
/**
 * Manual start - creates time-based trigger
 */
function orchestrateSharedDriveScanning() {
  removeBatchTrigger(); // Remove old trigger if exists
  
  // Create new trigger, running every 5 minutes
  ScriptApp.newTrigger("batchScanAllDrives")
    .timeBased()
    .everyMinutes(5)
    .create();
  
  logToSheetBatch(CONFIG.SPREADSHEET_ID, [
    ["INFO", "Orchestrator", "✅ Created periodic trigger (every 5 minutes)."]
  ]);
}

/***************************************************************
 * MAIN BATCH FUNCTION (BFS through ALL drives)
 ***************************************************************/
/**
 * Main batch scanning function using breadth-first search
 */
function batchScanAllDrives() {
  // Load list of drives
  const allDrives = listSharedDrivesWithAPI();
  
  // Load (or create) checkpoint and finalData
  let checkpoint = loadJsonFile(CONFIG.CHECKPOINT_FOLDER_ID, CONFIG.CHECKPOINT_FILE_NAME) || {};
  checkpoint.driveScanStatus = checkpoint.driveScanStatus || {}; // { driveId: { queue:[], finished:false } }
  
  let finalData = loadJsonFile(CONFIG.FINAL_JSON_FOLDER_ID, CONFIG.FINAL_DATA_FILE_NAME) || {
    processedDrives: [], // list of drives we have completed
    folders: [],
    files: []
  };
  
  // Track if any drive is still processing
  let anyNotFinished = false;
  
  // Process drives
  allDrives.forEach(drive => {
    // If status doesn't exist for this drive, initialize it
    if (!checkpoint.driveScanStatus[drive.id]) {
      let rootId = getRootFolderOfDrive(drive.id); // find root folder
      // initial queue
      checkpoint.driveScanStatus[drive.id] = {
        queue: rootId ? [rootId] : [],
        finished: false
      };
    }
    
    let driveStatus = checkpoint.driveScanStatus[drive.id];
    
    // If drive is already finished, skip
    if (driveStatus.finished) {
      return; 
    }
    
    // We're here because drive is not finished => do BFS
    anyNotFinished = true; // at least one drive is not finished yet
    
    // Take up to FOLDERS_PER_RUN folders from queue
    let foldersToProcess = driveStatus.queue.splice(0, CONFIG.FOLDERS_PER_RUN);
    if (foldersToProcess.length > 0) {
      // Log how many folders we're processing
      logToSheetBatch(CONFIG.SPREADSHEET_ID, [
        ["INFO", "BatchScan", `Drive: ${drive.name} – processing ${foldersToProcess.length} folders.`]
      ]);
    }
    
    foldersToProcess.forEach(folderId => {
      // This is one BFS batch (1 folder)
      // Store intermediate result in partialResult => then transfer to finalData
      let partialResult = {
        folders: [],
        files: [],
        newSubfolderIds: []
      };
      
      // Process 1 folder
      processSingleFolder(folderId, partialResult);
      
      // Move from partialResult to finalData
      finalData.folders.push(...partialResult.folders);
      finalData.files.push(...partialResult.files);
      
      // Add newly found subfolders to end of queue
      driveStatus.queue.push(...partialResult.newSubfolderIds);
    });
    
    // After processing folders:
    // If queue is empty => drive is finished
    if (driveStatus.queue.length === 0) {
      driveStatus.finished = true;
      finalData.processedDrives.push({
        driveId: drive.id,
        driveName: drive.name,
        finishedAt: new Date().toISOString()
      });
      logToSheetBatch(CONFIG.SPREADSHEET_ID, [
        ["INFO", "BatchScan", `✅ Drive ${drive.name} was completely scanned.`]
      ]);
    }
  });
  
  // Save checkpoint and finalData
  saveJsonFile(CONFIG.CHECKPOINT_FOLDER_ID, CONFIG.CHECKPOINT_FILE_NAME, checkpoint);
  saveJsonFile(CONFIG.FINAL_JSON_FOLDER_ID, CONFIG.FINAL_DATA_FILE_NAME, finalData);
  
  // If no drive is unfinished, cancel trigger
  if (!anyNotFinished) {
    logToSheetBatch(CONFIG.SPREADSHEET_ID, [
      ["INFO", "BatchScan", "✅ All drives (and their folders/files) have been completely processed. Canceling trigger."]
    ]);
    removeBatchTrigger();
  } else {
    // Otherwise just log that next run will continue
    logToSheetBatch(CONFIG.SPREADSHEET_ID, [
      ["INFO", "BatchScan", "Drives are still not finished – next run will continue."]
    ]);
  }
}

/***************************************************************
 * FOLDER PROCESSING FUNCTIONS
 ***************************************************************/
/**
 * Helper function for processing 1 folder = BFS one step
 * @param {string} folderId - Google Drive folder ID
 * @param {Object} partialResult - Object to store results
 */
function processSingleFolder(folderId, partialResult) {
  try {
    const folder = DriveApp.getFolderById(folderId);
    
    // Record folder info
    partialResult.folders.push({
      id: folderId,
      name: folder.getName(),
      time: new Date().toISOString()
    });
    
    // Find subfolders
    const subfolders = folder.getFolders();
    while (subfolders.hasNext()) {
      const sub = subfolders.next();
      partialResult.folders.push({
        id: sub.getId(),
        name: sub.getName(),
        parent: folderId,
        time: new Date().toISOString()
      });
      // Add to BFS queue
      partialResult.newSubfolderIds.push(sub.getId());
    }
    
    // Find files
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      partialResult.files.push({
        id: f.getId(),
        name: f.getName(),
        parent: folderId,
        time: new Date().toISOString()
      });
    }
    
  } catch (e) {
    // If folder doesn't exist or we don't have access
    Logger.log("Error reading folder " + folderId + ": " + e);
  }
}

/**
 * Removes time-based trigger that calls batchScanAllDrives()
 */
function removeBatchTrigger() {
  const allTriggers = ScriptApp.getProjectTriggers();
  allTriggers.forEach(trigger => {
    if (trigger.getHandlerFunction() === "batchScanAllDrives") {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

/***************************************************************
 * DRIVE API FUNCTIONS
 ***************************************************************/
/**
 * Loads list of shared drives (excluding excluded ones)
 * Requires enabled Advanced Drive service
 * @returns {Array} - Array of drive objects
 */
function listSharedDrivesWithAPI() {
  let drives = [];
  let pageToken;
  do {
    const response = Drive.Drives.list({
      pageSize: 100,
      fields: "nextPageToken, drives(id, name)",
      pageToken: pageToken
    });
    if (response.drives) {
      drives.push(...response.drives);
    }
    pageToken = response.nextPageToken;
  } while (pageToken);
  
  // Filter out drives we don't want
  drives = drives.filter(d => !CONFIG.EXCLUDED_DRIVE_IDS.includes(d.id));
  return drives;
}

/**
 * Finds root folder of shared drive (Advanced Drive service)
 * @param {string} driveId - Shared drive ID
 * @returns {string|null} - Root folder ID or null
 */
function getRootFolderOfDrive(driveId) {
  // 1) Try simple DriveApp.getFolderById(driveId)
  try {
    const f = DriveApp.getFolderById(driveId);
    return f.getId();
  } catch (e) {
    // fallback: Advanced API
  }
  // 2) Advanced Drive API
  const res = Drive.Files.list({
    corpora: 'drive',
    driveId: driveId,
    q: "'root' in parents",
    includeItemsFromAllDrives: true,
    supportsAllDrives: true
  });
  
  if (res.files && res.files.length > 0) {
    return res.files[0].id;
  }
  
  return null;
}

/***************************************************************
 * JSON FILE MANAGEMENT
 ***************************************************************/
/**
 * Loads JSON file from Google Drive
 * @param {string} folderId - Google Drive folder ID
 * @param {string} fileName - JSON file name
 * @returns {Object|null} - Parsed JSON or null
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
    Logger.log("Error loading JSON: " + e);
    return null;
  }
}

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

/**
 * Batch logging to Google Sheets
 * @param {string} spreadsheetId - Google Sheets ID
 * @param {Array} logs - Array of log entries
 */
function logToSheetBatch(spreadsheetId, logs) {
  try {
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheets()[0];
    const timestamp = new Date().toISOString();
    logs.forEach(log => log.unshift(timestamp));
    sheet
      .getRange(sheet.getLastRow() + 1, 1, logs.length, logs[0].length)
      .setValues(logs);
  } catch (e) {
    Logger.log(`❌ Error writing to sheet: ${e.message}`);
  }
}

/***************************************************************
 * MONITORING AND MANAGEMENT FUNCTIONS
 ***************************************************************/

/**
 * Shows current scanning status
 */
function showScanProgress() {
  const checkpoint = loadJsonFile(CONFIG.CHECKPOINT_FOLDER_ID, CONFIG.CHECKPOINT_FILE_NAME);
  const finalData = loadJsonFile(CONFIG.FINAL_JSON_FOLDER_ID, CONFIG.FINAL_DATA_FILE_NAME);
  
  if (checkpoint && checkpoint.driveScanStatus) {
    let finished = 0;
    let total = 0;
    let totalQueueSize = 0;
    
    for (let driveId in checkpoint.driveScanStatus) {
      total++;
      const status = checkpoint.driveScanStatus[driveId];
      if (status.finished) {
        finished++;
      } else {
        totalQueueSize += status.queue.length;
      }
    }
    
    Logger.log(`📊 Scanning status:`);
    Logger.log(`   Drives: ${finished}/${total} completed`);
    Logger.log(`   Folders remaining in queue: ${totalQueueSize}`);
    
    if (finalData) {
      Logger.log(`📁 Total found:`);
      Logger.log(`   Folders: ${finalData.folders.length}`);
      Logger.log(`   Files: ${finalData.files.length}`);
    }
  } else {
    Logger.log("❌ Checkpoint file not found or empty");
  }
}

/**
 * Reset scanning - use with caution!
 */
function resetScanProgress() {
  const emptyCheckpoint = {
    driveScanStatus: {}
  };
  
  const emptyFinalData = {
    processedDrives: [],
    folders: [],
    files: []
  };
  
  saveJsonFile(CONFIG.CHECKPOINT_FOLDER_ID, CONFIG.CHECKPOINT_FILE_NAME, emptyCheckpoint);
  saveJsonFile(CONFIG.FINAL_JSON_FOLDER_ID, CONFIG.FINAL_DATA_FILE_NAME, emptyFinalData);
  
  logToSheetBatch(CONFIG.SPREADSHEET_ID, [
    ["WARNING", "Reset", "🔄 Scanning was reset to beginning."]
  ]);
  
  Logger.log("⚠️ Scanning was reset!");
}

/**
 * Shows list of all available drives
 */
function listAvailableDrives() {
  const allDrives = listSharedDrivesWithAPI();
  Logger.log(`📋 Available drives (${allDrives.length}):`);
  allDrives.forEach(drive => {
    Logger.log(`   ${drive.name} (${drive.id})`);
  });
}

/**
 * Stops automatic scanning
 */
function stopScanning() {
  removeBatchTrigger();
  logToSheetBatch(CONFIG.SPREADSHEET_ID, [
    ["INFO", "Manual", "⏹️ Automatic scanning was stopped."]
  ]);
  Logger.log("⏹️ Automatic scanning stopped");
}

/***************************************************************
 * USAGE EXAMPLES
 ***************************************************************

// Example 1: Start automatic scanning
// orchestrateSharedDriveScanning();

// Example 2: Check scanning progress
// showScanProgress();

// Example 3: List all available drives
// listAvailableDrives();

// Example 4: Stop automatic scanning
// stopScanning();

// Example 5: Reset scanning (use with caution!)
// resetScanProgress();

/***************************************************************
 * END OF SCRIPT
 ***************************************************************