/**
 * Google Apps Script - Reference Code
 * This file is for reference only. Copy this code to Google Apps Script and deploy as Web App.
 *
 * Steps to deploy:
 * 1. Go to https://script.google.com/
 * 2. Create a new project
 * 3. Paste the code below
 * 4. Create a Google Sheet with a sheet named "Leaderboard"
 * 5. Deploy > New deployment > Web app
 * 6. Set "Who has access" to "Anyone"
 * 7. Copy the Web app URL and set it as VITE_SHEET_API_URL environment variable
 *
 * Google Sheet columns (Leaderboard sheet):
 * A: timestamp
 * B: playerName
 * C: winStreak
 * D: bubblesCleared
 * E: purpleCardsGiven
 * F: redCardsGiven
 * G: totalScore
 */

export const googleAppsScriptCode = `
function doPost(e) {
  try {
    const data = e.parameter;
    return recordScore(data);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      'success': false,
      'message': err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName("Leaderboard");
    return ContentService.createTextOutput(JSON.stringify({
      'success': true,
      'leaderboard': getLeaderboardData(sheet)
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      'success': false,
      'message': err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function recordScore(data) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName("Leaderboard");
  const lastRow = sheet.getLastRow();

  // 記錄時間戳記
  const timestamp = new Date();
  const totalScore = Number(data.totalScore);

  // 將數據寫入工作表
  sheet.getRange(lastRow + 1, 1).setValue(timestamp);
  sheet.getRange(lastRow + 1, 2).setValue(data.playerName);
  sheet.getRange(lastRow + 1, 3).setValue(Number(data.winStreak));
  sheet.getRange(lastRow + 1, 4).setValue(Number(data.bubblesCleared));
  sheet.getRange(lastRow + 1, 5).setValue(Number(data.purpleCardsGiven));
  sheet.getRange(lastRow + 1, 6).setValue(Number(data.redCardsGiven));
  sheet.getRange(lastRow + 1, 7).setValue(totalScore);

  // 依總分排序（第7欄），只保留前 10 名
  sortAndTrimLeaderboard(sheet);

  // 計算玩家名次
  const playerRank = findPlayerRank(sheet, totalScore);

  return ContentService.createTextOutput(JSON.stringify({
    'success': true,
    'message': '已成功記錄',
    'leaderboard': getLeaderboardData(sheet),
    'playerRank': playerRank
  })).setMimeType(ContentService.MimeType.JSON);
}

function sortAndTrimLeaderboard(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return; // 只有標題列

  // 取得資料範圍（不含標題）
  const dataRange = sheet.getRange(2, 1, lastRow - 1, 7);

  // 依第7欄（totalScore）降序排序
  dataRange.sort({ column: 7, ascending: false });

  // 刪除第 11 名之後的資料
  if (lastRow > 11) {
    sheet.deleteRows(12, lastRow - 11);
  }
}

function getLeaderboardData(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return []; // 只有標題列

  const numRows = Math.min(lastRow - 1, 10); // 最多取 10 筆
  const data = sheet.getRange(2, 1, numRows, 7).getValues();

  return data.map((row, index) => ({
    rank: index + 1,
    playerName: row[1],
    totalScore: row[6]
  }));
}

function findPlayerRank(sheet, score) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;

  const numRows = Math.min(lastRow - 1, 10);
  const data = sheet.getRange(2, 7, numRows, 1).getValues(); // 只取 totalScore 欄

  for (let i = 0; i < data.length; i++) {
    if (data[i][0] === score) return i + 1;
  }
  return null; // 未進入前 10 名
}
`;
