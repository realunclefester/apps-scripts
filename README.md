# Google Apps Script Collection

A collection of utility Google Apps Scripts for automating common data processing tasks.

## 📁 Scripts Overview

### 🔍 record_extractor.js
Extracts specific records from JSON databases by archive ID.
- Search and extract records by unique identifier
- Support for batch extraction of multiple records
- Timestamp-based file naming for extracted data

### 📄 file_processor.js
Automatic processor for files from any Google Drive folder.
- Process various file types (text, JSON, PDF, Google Docs)
- Generate unified database records with metadata
- Automatic content extraction and indexing

### 📊 json_to_sheets.js
Exports JSON data to Google Sheets with automatic formatting.
- Convert JSON files to structured spreadsheets
- Handle nested objects and arrays
- Dynamic header generation

### 🗂️ drive_scanner.js
Breadth-first search scanner for Google Drive systems.
- Scan shared drives and folders systematically
- Progress tracking with checkpoint system
- Batch processing with configurable limits

### 📈 sheets_to_json.js
Converts Google Sheets data to JSON format with metadata.
- Export spreadsheet data as structured JSON
- Automatic backup functionality
- Data type preservation and validation

## 🚀 Quick Setup

### 1. Prerequisites
- Google Apps Script account
- Google Drive API enabled (for advanced features)
- Appropriate folder/file permissions

### 2. Installation
1. Open [Google Apps Script](https://script.google.com)
2. Create a new project
3. Copy the desired script content
4. Update the `CONFIG` object with your IDs:

```javascript
const CONFIG = {
  FOLDER_ID: "your_folder_id_here",
  SPREADSHEET_ID: "your_spreadsheet_id_here",
  // ... other configuration values
};
```

### 3. Configuration

Each script contains a `CONFIG` object at the top that needs to be customized:

#### Finding Google Drive IDs
- **Folder ID**: From URL `https://drive.google.com/drive/folders/[FOLDER_ID]`
- **File ID**: From URL `https://docs.google.com/spreadsheets/d/[FILE_ID]`
- **Spreadsheet ID**: Same as File ID for Google Sheets

#### Required Permissions
Scripts may require the following permissions:
- Google Drive API (for file operations)
- Google Sheets API (for spreadsheet operations)
- External URL access (for advanced features)

## 📋 Usage Examples

### Record Extractor
```javascript
// Extract single record
exportRowByArchiveId();

// Extract with custom parameters
exportRowByArchiveIdAdvanced(
  "archive-id-123",
  "source_file_id",
  "target_folder_id"
);

// Batch extraction
exportMultipleRowsByArchiveIds([
  "archive-id-1",
  "archive-id-2",
  "archive-id-3"
]);
```

### File Processor
```javascript
// Manual scan
scanInbox();

// Set up automatic processing (every 10 minutes)
setInboxTriggerManual();

// View statistics
showInboxStats();
```

### Drive Scanner
```javascript
// Start scanning
orchestrateSharedDriveScanning();

// Check progress
showScanProgress();

// Stop scanning
stopScanning();
```

## ⚙️ Advanced Configuration

### Trigger Management
Most scripts support automatic execution via time-based triggers:

```javascript
// Set up automatic processing
ScriptApp.newTrigger("functionName")
  .timeBased()
  .everyMinutes(10)
  .create();
```

### Error Handling
All scripts include comprehensive error handling and logging:
- Progress tracking in Google Sheets
- Detailed error messages
- Automatic retry mechanisms where applicable

## 🔧 Customization

### Adding New File Types
For `file_processor.js`, extend the `getFileContent` function:

```javascript
function getFileContent(driveFile, extension, mimeType) {
  // Add your custom file type handling
  if (extension === "custom") {
    return processCustomFile(driveFile);
  }
  // ... existing code
}
```

### Custom Metadata
Modify the record structure in `createUnifiedRecord`:

```javascript
metadata: {
  archive_id: generateArchiveId(),
  custom_field: "your_value",
  // ... other metadata
}
```

## 📊 Monitoring

### Log Sheets
Scripts automatically create log sheets with columns:
- **Time**: Execution timestamp
- **Level**: INFO, WARNING, ERROR
- **Function**: Source function name
- **Message**: Detailed message

### Progress Tracking
Long-running operations (like drive scanning) maintain progress files:
- `checkpoint.json`: Current processing state
- `finalData.json`: Accumulated results

## 🛡️ Security Notes

- Never commit files with real Google Drive IDs
- Use service accounts for production deployments
- Review permissions before enabling external API access
- Regularly audit trigger executions

## 🤝 Contributing

1. Test scripts with sample data first
2. Follow existing code structure and commenting style
3. Update CONFIG examples when adding new parameters
4. Include usage examples for new functions

## 📝 License

This collection is provided as-is for educational and automation purposes. Please review Google's Apps Script terms of service for commercial usage.

---

**Generated with [Claude Code](https://claude.ai/code)**