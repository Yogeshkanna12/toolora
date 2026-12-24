/**
 * Emails the feedback of the website from your own Google account. Runs at script.google.com, not on the website.
 * It can only write to the address below, and only for someone who knows the secret code.
 *
 * 1. Write the address that receives the feedback between the quotes.
 * 2. Save, choose "setup" at the top and press Run. It sends a test email and shows the secret code.
 * 3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 */
const RECIPIENT = "";

function setup() {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(RECIPIENT)) throw new Error("Write the address that receives the feedback between the quotes of RECIPIENT, save, and run setup again.");
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty("SECRET") || (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  properties.setProperty("SECRET", secret);
  MailApp.sendEmail({ to: RECIPIENT, name: "Toolsmith", subject: "Toolsmith feedback: test", body: "This is a test. Feedback from the website will arrive like this." });
  console.log("Test email sent. Secret code for FEEDBACK_SCRIPT_SECRET (keep it private):\n" + secret);
}

function doPost(event) {
  const answer = (reason) => ContentService.createTextOutput(JSON.stringify(reason ? { ok: false, reason: reason } : { ok: true })).setMimeType(ContentService.MimeType.JSON);
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("SECRET");
    if (!secret || !RECIPIENT) return answer("setup");
    const mail = JSON.parse(event.postData.contents);
    if (mail.secret !== secret) return answer("secret");
    if (MailApp.getRemainingDailyQuota() < 1) return answer("quota");
    MailApp.sendEmail({ to: RECIPIENT, name: "Toolsmith", replyTo: String(mail.replyTo), subject: String(mail.subject), body: String(mail.text), htmlBody: String(mail.html) });
    return answer();
  } catch (error) {
    return answer("failed");
  }
}
