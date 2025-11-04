const fs = require('fs');
const path = require('path');

// Path files
const dataJsonPath = path.join(__dirname, 'data.json');
const soldJsonPath = path.join(__dirname, 'sold.json');
const qrImagePath = path.join(__dirname, 'qr.png');

// Fungsi untuk handle menu 1
function handleMenu1(bot, chatId, user) {
  const username = user.username || user.first_name || 'User';
  
  console.log('Menu1 handler, chatId:', chatId, 'type:', typeof chatId); // Debug log
  
  // Cek apakah masih ada data tersedia
  const availableData = getAvailableData();
  
  if (availableData.length === 0) {
    bot.sendMessage(chatId, '❌ Maaf, stok data sudah habis. Silakan hubungi admin.');
    return;
  }
  
  // Kirim QRIS
  if (fs.existsSync(qrImagePath)) {
    bot.sendPhoto(chatId, qrImagePath, {
      caption: '💳 *PEMBAYARAN*\n\nSilakan transfer sesuai harga yang tertera.\n\n⏳ Harap tunggu, konfirmasi manual.\n\n📸 Setelah transfer, kirim bukti transfer (foto) ke chat ini.',
      parse_mode: 'Markdown'
    });
    
    // Simpan ke pending orders - Pastikan chatId adalah number
    const { pendingOrders } = require('./index');
    const numericChatId = typeof chatId === 'string' ? parseInt(chatId) : chatId;
    
    pendingOrders.set(numericChatId, {
      userId: numericChatId,
      username: username,
      menu: 'Menu 1 - Email & Password',
      status: 'waiting_payment',
      timestamp: Date.now()
    });
    
    console.log('Order saved, pending orders:', Array.from(pendingOrders.keys())); // Debug log
  } else {
    bot.sendMessage(chatId, '❌ Error: File QRIS tidak ditemukan. Hubungi admin.');
  }
}

// Fungsi untuk mendapatkan data yang tersedia
function getAvailableData() {
  try {
    // Baca data.json
    const allData = JSON.parse(fs.readFileSync(dataJsonPath, 'utf8'));
    
    // Baca sold.json jika ada
    let soldData = [];
    if (fs.existsSync(soldJsonPath)) {
      soldData = JSON.parse(fs.readFileSync(soldJsonPath, 'utf8'));
    }
    
    // Filter data yang belum terjual
    const soldNumbers = soldData.map(item => item.No);
    const availableData = allData.filter(item => !soldNumbers.includes(item.No));
    
    return availableData;
  } catch (error) {
    console.error('Error reading data:', error);
    return [];
  }
}

// Fungsi untuk mengirim data ke user
async function sendData(bot, chatId, orderData) {
  try {
    const availableData = getAvailableData();
    
    if (availableData.length === 0) {
      bot.sendMessage(chatId, '❌ Maaf, stok data sudah habis.');
      return;
    }
    
    // Ambil 1 data pertama yang tersedia
    const dataToSend = availableData[0];
    
    // Kirim data ke user
    const message = `✅ *PEMBAYARAN DIKONFIRMASI*\n\n📦 *Data Anda:*\n\n📧 Email: \`${dataToSend.Email}\`\n🔑 Password: ${dataToSend.Password}\n\n_Jika ada kendala terkait penggunaan email harap hubungi admin @igimonsan !!_\n\nKetik /start untuk order lagi.`;
    
    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    
    // Simpan ke sold.json
    saveSoldData(dataToSend);
    
    // Kirim notifikasi ke admin
    const { adminId } = require('./index');
    await bot.sendMessage(adminId, `✅ Data No.${dataToSend.No} berhasil dikirim ke @${orderData.username}`);
    
  } catch (error) {
    console.error('Error sending data:', error);
    bot.sendMessage(chatId, '❌ Terjadi kesalahan saat mengirim data. Hubungi admin.');
  }
}

// Fungsi untuk menyimpan data yang sudah terjual
function saveSoldData(data) {
  try {
    let soldData = [];
    
    // Baca sold.json jika ada
    if (fs.existsSync(soldJsonPath)) {
      soldData = JSON.parse(fs.readFileSync(soldJsonPath, 'utf8'));
    }
    
    // Tambahkan data baru dengan timestamp
    soldData.push({
      No: data.No,
      Email: data.Email,
      soldAt: new Date().toISOString()
    });
    
    // Simpan kembali
    fs.writeFileSync(soldJsonPath, JSON.stringify(soldData, null, 2));
    
    console.log(`✅ Data No.${data.No} disimpan ke sold.json`);
  } catch (error) {
    console.error('Error saving sold data:', error);
  }
}

module.exports = {
  handleMenu1,
  sendData
};