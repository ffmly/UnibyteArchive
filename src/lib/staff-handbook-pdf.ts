import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type StaffDetails = { name: string; email: string; role: string; uid: string; onboardingLink?: string };
const navy = rgb(0.055, 0.11, 0.22);
const blue = rgb(0.12, 0.34, 0.79);
const muted = rgb(0.39, 0.45, 0.55);
const white = rgb(1, 1, 1);
const paper = rgb(0.97, 0.98, 1);
const line = rgb(0.87, 0.9, 0.94);

function drawText(page: PDFPage, value: string, x: number, y: number, font: PDFFont, size: number, color = navy, maxWidth = 490) {
  const words = value.split(/\s+/).flatMap((word) => {
    const chunks: string[] = [];
    let chunk = '';
    for (const character of word) {
      if (font.widthOfTextAtSize(chunk + character, size) > maxWidth && chunk) {
        chunks.push(chunk); chunk = character;
      } else chunk += character;
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  });
  let row = '', cursor = y;
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > maxWidth && row) {
      page.drawText(row, { x, y: cursor, font, size, color });
      cursor -= size * 1.55;
      row = word;
    } else row = next;
  }
  if (row) page.drawText(row, { x, y: cursor, font, size, color });
  return cursor - size * 1.55;
}

function pageBase(document: PDFDocument, pageNumber: number, regular: PDFFont, bold: PDFFont) {
  const page = document.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: paper });
  page.drawRectangle({ x: 0, y: 0, width: 18, height: 841.89, color: blue });
  page.drawText('UNIBYTE ARCHIVE', { x: 55, y: 792, font: bold, size: 13, color: navy });
  page.drawLine({ start: { x: 55, y: 775 }, end: { x: 540, y: 775 }, thickness: 1, color: line });
  page.drawLine({ start: { x: 55, y: 62 }, end: { x: 540, y: 62 }, thickness: 1, color: line });
  page.drawText('Internal staff document - share privately', { x: 55, y: 44, font: regular, size: 9, color: muted });
  page.drawText(`${pageNumber} / 3`, { x: 511, y: 44, font: bold, size: 9, color: muted });
  return page;
}

export async function makeStaffHandbookPdf(details: StaffDetails): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  document.setTitle(`Unibyte Archive - ${details.role} account guide`);
  document.setAuthor('Unibyte Archive');
  document.setSubject('Private staff onboarding guide');
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const arabicFont = await document.embedFont(readFileSync(join(process.cwd(), 'public', 'fonts', 'NotoSansArabic.ttf')), { subset: true });
  const nameFont = /[\u0600-\u06ff]/.test(details.name) ? arabicFont : bold;

  const cover = pageBase(document, 1, regular, bold);
  cover.drawRectangle({ x: 55, y: 295, width: 485, height: 415, color: navy });
  cover.drawCircle({ x: 482, y: 646, size: 98, color: blue, opacity: 0.55 });
  cover.drawCircle({ x: 510, y: 374, size: 66, color: blue, opacity: 0.35 });
  cover.drawText('STAFF', { x: 87, y: 620, font: bold, size: 40, color: white });
  cover.drawText('ACCOUNT GUIDE', { x: 87, y: 572, font: bold, size: 40, color: white });
  cover.drawRectangle({ x: 87, y: 540, width: 74, height: 5, color: rgb(0.44, 0.71, 1) });
  cover.drawText('دليل حساب المسؤول', { x: 87, y: 508, font: arabicFont, size: 14, color: white });
  drawText(cover, details.name, 87, 468, nameFont, 22, white, 375);
  drawText(cover, `${details.role.toUpperCase()} / UNIBYTE ARCHIVE`, 87, 420, regular, 12, white, 380);
  drawText(cover, 'Your access, responsibilities and operating rules in one place.', 55, 251, regular, 14, navy, 475);
  drawText(cover, `Prepared ${new Date().toISOString().slice(0, 10)}`, 55, 200, regular, 10, muted);

  const account = pageBase(document, 2, regular, bold);
  account.drawText('01  Account details', { x: 55, y: 725, font: bold, size: 26, color: navy });
  account.drawText('معلومات الحساب', { x: 55, y: 706, font: arabicFont, size: 11, color: blue });
  drawText(account, 'Use the email below to sign in. Your role controls the tools available to you.', 55, 687, regular, 12, muted);
  const fields = [
    ['NAME', details.name], ['ROLE', details.role.toUpperCase()], ['EMAIL', details.email],
    ['ACCOUNT ID', details.uid], ['SIGN IN', 'https://archive.unibyteclub.tech/admin'],
  ];
  const arabicLabels: Record<string, string> = { NAME: 'الاسم', ROLE: 'الدور', EMAIL: 'البريد الإلكتروني',
    'ACCOUNT ID': 'معرّف الحساب', 'SIGN IN': 'رابط الدخول' };
  let y = 610;
  for (const [label, value] of fields) {
    account.drawRectangle({ x: 55, y: y - 32, width: 485, height: 67, color: white });
    account.drawText(label, { x: 70, y: y + 12, font: bold, size: 9, color: blue });
    const arabicLabel = arabicLabels[label];
    account.drawText(arabicLabel, { x: 525 - arabicFont.widthOfTextAtSize(arabicLabel, 9),
      y: y + 12, font: arabicFont, size: 9, color: blue });
    drawText(account, value, 70, y - 9, label === 'NAME' ? nameFont : regular, 11, navy, 450);
    y -= 81;
  }
  if (details.onboardingLink) {
    account.drawText('ONE-TIME PASSWORD SETUP LINK', { x: 55, y: 175, font: bold, size: 10, color: blue });
    drawText(account, details.onboardingLink, 55, 153, regular, 9, navy, 482);
    drawText(account, 'This link expires. Keep this document private and delete it after setup.', 55, 95, regular, 10, muted);
  } else {
    drawText(account, 'Request a fresh password setup link from the owner if you cannot sign in.', 55, 167, regular, 11, muted);
  }

  const guide = pageBase(document, 3, regular, bold);
  guide.drawText('02  Guidance and rules', { x: 55, y: 725, font: bold, size: 26, color: navy });
  guide.drawText('توجيهات وقواعد العمل', { x: 55, y: 700, font: arabicFont, size: 11, color: blue });
  const roleGuidance: Record<string, [string, string]> = {
    admin: ['Manage the archive', 'Review contributions, maintain modules and exams, and check the effect of each change before publishing.'],
    reviewer: ['Review exam files carefully', 'Open each Drive link, verify the year, module and university, and reject unclear or duplicate entries with a useful reason.'],
    operations: ['Monitor operations', 'Track archive usage and report errors, broken paths and unusual activity to the owner.'],
  };
  const items = [
    ['Protect your account', 'Set a unique password. Do not share your password, setup link or active session with anyone.'],
    ['Stay within your role', 'Use only the tools assigned to your role. Ask the owner before changing access or publishing sensitive material.'],
    roleGuidance[details.role] || roleGuidance.reviewer,
    ['Respect contributors', 'Use clear, polite feedback. Do not expose contributor email addresses or private account details.'],
    ['Keep an audit trail', 'Use the dashboard for administrative actions. Do not edit database records outside the approved workflow.'],
    ['Report problems', 'If you notice a suspicious account, broken link, exposed data or incorrect exam, inform the owner promptly.'],
  ];
  const arabicRules = [
    'استعمل كلمة سر قوية ولا تشارك رابط التفعيل أو الجلسة.',
    'التزم بصلاحيات دورك واسأل الأونر قبل أي تغيير حساس.',
    details.role === 'admin' ? 'راجع الطلبات والمواد والامتحانات قبل النشر.'
      : details.role === 'operations' ? 'راقب الإحصائيات وبلّغ عن الأخطاء والنشاط غير المعتاد.'
        : 'تحقق من الرابط والسنة والمادة وفسّر سبب الرفض.',
    'احترم المساهمين ولا تكشف معلوماتهم الخاصة.',
    'استعمل لوحة التحكم حتى يبقى كل إجراء مسجّلًا.',
    'بلّغ الأونر فورًا عن رابط مكسور أو حساب مشبوه.',
  ];
  let cursor = 675;
  for (let index = 0; index < items.length; index++) {
    const [title, description] = items[index];
    guide.drawCircle({ x: 67, y: cursor + 1, size: 12, color: blue });
    guide.drawText(String(index + 1), { x: 63, y: cursor - 3, font: bold, size: 10, color: white });
    guide.drawText(title, { x: 91, y: cursor, font: bold, size: 14, color: navy });
    drawText(guide, description, 91, cursor - 25, regular, 10.5, muted, 430);
    const arabicRule = arabicRules[index];
    guide.drawText(arabicRule, { x: 540 - arabicFont.widthOfTextAtSize(arabicRule, 9.5),
      y: cursor - 61, font: arabicFont, size: 9.5, color: blue });
    cursor -= 92;
  }
  return document.save();
}
