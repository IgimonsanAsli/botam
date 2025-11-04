require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');
const path = require('path');

const token = process.env.BOT_TOKEN;
const adminId = process.env.ADMIN_ID;
const bot = new TelegramBot(token, { polling: true });

// Import menu handlers
const menu1Handler = require('./menu1');

// Storage untuk tracking orders
const pendingOrders = new Map();

// Command /start
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const username = msg.from.username || msg.from.first_name || 'User';
  
  console.log('Start command from chatId:', chatId, 'type:', typeof chatId); // Debug log
  
  const welcomeMessage = `Selamat datang @${username}! 👋\n\nSilakan pilih menu:\n\n1️⃣ Order Email & Password\n\nKirim angka untuk memilih menu:`;
  
  bot.sendMessage(chatId, welcomeMessage);
});

// Handle text messages
bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  
  // Skip jika command
  if (text && text.startsWith('/')) return;
  
  // Handle pemilihan menu
  if (text === '1') {
    menu1Handler.handleMenu1(bot, chatId, msg.from);
    return;
  }
  
  // Handle callback dari pending order (jika user mengirim text saat menunggu)
  if (pendingOrders.has(chatId)) {
    const orderData = pendingOrders.get(chatId);
    if (orderData.status === 'waiting_payment') {
      bot.sendMessage(chatId, '⏳ Silakan kirim bukti transfer dalam bentuk foto.');
    }
  }
});

// Handle photo (bukti transfer)
bot.on('photo', (msg) => {
  const chatId = msg.chat.id;
  const username = msg.from.username || msg.from.first_name || 'User';
  
  console.log('Photo received from chatId:', chatId, 'type:', typeof chatId); // Debug log
  
  if (pendingOrders.has(chatId)) {
    const orderData = pendingOrders.get(chatId);
    
    if (orderData.status === 'waiting_payment') {
      // Update status
      orderData.status = 'waiting_confirmation';
      orderData.proofPhotoId = msg.photo[msg.photo.length - 1].file_id;
      pendingOrders.set(chatId, orderData);
      
      console.log('Order updated, pending orders:', Array.from(pendingOrders.keys())); // Debug log
      
      // Kirim ke admin
      const adminMessage = `🔔 *PESANAN MASUK*\n\n👤 Username: @${username}\n👤 User ID: \`${chatId}\`\n📦 Menu: ${orderData.menu}\n\n_Silakan konfirmasi pesanan ini:_`;
      
      bot.sendPhoto(adminId, msg.photo[msg.photo.length - 1].file_id, {
        caption: adminMessage,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Konfirmasi', callback_data: `confirm_${chatId}` },
              { text: '❌ Reject', callback_data: `reject_${chatId}` }
            ]
          ]
        }
      });
      
      bot.sendMessage(chatId, '✅ Bukti transfer diterima!\n⏳ Menunggu konfirmasi admin...');
    }
  } else {
    bot.sendMessage(chatId, '❌ Order tidak ditemukan. Silakan mulai dengan /start dan pilih menu terlebih dahulu.');
  }
});

// Handle callback queries (tombol)
bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;
  
  console.log('Callback received:', data); // Debug log
  
  // Admin confirmation
  if (data.startsWith('confirm_')) {
    const userChatId = parseInt(data.replace('confirm_', ''));
    
    console.log('User chat ID:', userChatId); // Debug log
    console.log('Pending orders:', Array.from(pendingOrders.keys())); // Debug log
    
    if (pendingOrders.has(userChatId)) {
      const orderData = pendingOrders.get(userChatId);
      
      // Update status
      orderData.status = 'confirmed';
      
      bot.answerCallbackQuery(query.id, { text: '✅ Pesanan dikonfirmasi!' });
      
      try {
        await bot.editMessageCaption('✅ *PESANAN DIKONFIRMASI*', {
          chat_id: chatId,
          message_id: query.message.message_id,
          parse_mode: 'Markdown'
        });
      } catch (e) {
        console.log('Error editing message:', e.message);
      }
      
      // Kirim data ke user
      await menu1Handler.sendData(bot, userChatId, orderData);
      
      // Hapus dari pending orders
      pendingOrders.delete(userChatId);
    } else {
      bot.answerCallbackQuery(query.id, { text: '❌ Order tidak ditemukan!' });
    }
  } else if (data.startsWith('reject_')) {
    const userChatId = parseInt(data.replace('reject_', ''));
    
    if (pendingOrders.has(userChatId)) {
      bot.answerCallbackQuery(query.id, { text: '❌ Pesanan ditolak!' });
      
      try {
        await bot.editMessageCaption('❌ *PESANAN DITOLAK*', {
          chat_id: chatId,
          message_id: query.message.message_id,
          parse_mode: 'Markdown'
        });
      } catch (e) {
        console.log('Error editing message:', e.message);
      }
      
      await bot.sendMessage(userChatId, '❌ Maaf, pesanan Anda ditolak oleh admin.\n\nSilakan hubungi admin untuk informasi lebih lanjut atau coba order kembali dengan /start');
      
      // Hapus dari pending orders
      pendingOrders.delete(userChatId);
    } else {
      bot.answerCallbackQuery(query.id, { text: '❌ Order tidak ditemukan!' });
    }
  }
});

// Export untuk digunakan di module lain
module.exports = { bot, pendingOrders, adminId };

console.log('✅ Bot is running...');