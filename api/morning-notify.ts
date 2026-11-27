import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Vercel Serverless Function & Cron endpoint (/api/morning-notify)
 * Runs daily via Vercel Cron (0 0 * * * UTC = 07:00 ICT) to push a morning
 * reminder via LINE Messaging API or custom Webhook when configured in Vercel Env Vars.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers['authorization'];
    if (authHeader !== `Bearer ${cronSecret}`) {
      res.statusCode = 401;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
      return;
    }
  }

  const now = new Date();
  const bangkokNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const thaiDays = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ];

  const dayName = thaiDays[bangkokNow.getUTCDay()];
  const dayNum = bangkokNow.getUTCDate();
  const monthName = thaiMonths[bangkokNow.getUTCMonth()];
  const beYear = bangkokNow.getUTCFullYear() + 543;
  const thaiDateLabel = `วัน${dayName} ที่ ${dayNum} ${monthName} ${beYear}`;

  const appUrl =
    process.env.APP_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '')}`
      : 'https://bossstatus.vercel.app');

  const messageText = [
    `☀️ แจ้งเตือนประจำเช้า — ${thaiDateLabel}`,
    'กรุณาตรวจสอบและลงข้อมูลการปฏิบัติงานผู้บริหารประจำวัน เพื่อคัดลอกส่งลงกลุ่ม LINE',
    `เปิดระบบลงข้อมูล: ${appUrl}`,
    'ดูปฏิทิน: https://bossstatus.vercel.app/view',
  ]
    .filter(Boolean)
    .join('\n');

  const lineChannelToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const lineTargetId = process.env.LINE_TARGET_ID;
  const customWebhookUrl = process.env.MORNING_WEBHOOK_URL;

  try {
    if (lineChannelToken && lineTargetId) {
      const lineResp = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${lineChannelToken}`,
        },
        body: JSON.stringify({
          to: lineTargetId,
          messages: [{ type: 'text', text: messageText }],
        }),
      });

      if (!lineResp.ok) {
        const errText = await lineResp.text();
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: `LINE API error: ${errText}` }));
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true, channel: 'line_messaging_api', date: thaiDateLabel }));
      return;
    }

    if (customWebhookUrl) {
      const hookResp = await fetch(customWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: messageText, date: thaiDateLabel }),
      });

      if (!hookResp.ok) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: `Webhook error: ${hookResp.status}` }));
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true, channel: 'webhook', date: thaiDateLabel }));
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        configured: false,
        date: thaiDateLabel,
        preview: messageText,
        note: 'Set LINE_CHANNEL_ACCESS_TOKEN + LINE_TARGET_ID or MORNING_WEBHOOK_URL in Vercel Environment Variables to push automatically.',
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  }
}
