const nodemailer = require('nodemailer');
const axios = require('axios');

//node mailer
const transporter = nodemailer.createTransport({
    host: 'smtp.hostinger.com', 
    port: 587, 
    secure: false, 
    auth: {
        user: 'contact@dype.tech',
        pass: 'Hotstar@25'
    }
});

statusFilePath = "./db/status.json";

async function sendEmail(title, body, email) {
    let statusFile = JSON.parse(fs.readFileSync(statusFilePath, "utf-8"));
    if (!statusFile.email || statusFile.email == "") return;
    try {
        let info = await transporter.sendMail({
            from: '"UdayPS" <contact@dype.tech>',
            to: email,                            
            subject: title,                            
            text: body,                            
            html: `<b>${body}</b>`                            
        });

        console.log('Email sent: %s', info.messageId);
    } catch (error) {
        console.error('Error sending email:', error);
    }
}

// Function to send a Discord webhook
async function sendDiscordWebhook(title, body) {
    let statusFile = JSON.parse(fs.readFileSync(statusFilePath, "utf-8"));
    if (!statusFile.discordWebhook || statusFile.discordWebhook == "") return;
    try {
        const webhookUrl = 'https://discord.com/api/webhooks/1274727744147558441/tVSfog6w76zf3milbcVZD3yBVRxa-x9YupRMln2_SawvhUt2-e0r3FqUQMpq_6XnWZDE';

        await axios.post(webhookUrl, {
            content: `**${title}**\n${body}`
        });

        console.log('Discord webhook sent');
    } catch (error) {
        console.error('Error sending Discord webhook:', error);
    }
}

// Exported function that sends both email and Discord webhook
async function notify(title, body) {
    await sendEmail(title, body);
    await sendDiscordWebhook(title, body);
}

module.exports = {
    notify
};
