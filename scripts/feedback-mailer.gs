/**
 * Toolsmith feedback mailer. Runs at script.google.com in your own Google account, not on the website.
 * It can only write to RECIPIENT, and only for a caller who knows the secret code.
 *
 * 1. Check that RECIPIENT holds the address that receives the feedback, and save.
 * 2. Choose "setup" at the top and press Run. It sends a test email and shows the secret code.
 * 3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 */
const RECIPIENT = "";
const SENDER_NAME = "Toolsmith";
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const LIMITS = { replyTo: 254, subject: 200, text: 10000, html: 40000 };

/** Run this once by hand. Running it again keeps the same secret code. */
function setup() {
  if (!EMAIL.test(RECIPIENT)) throw new Error("Write the address that receives the feedback between the quotes of RECIPIENT, save, and run setup again.");
  const properties = PropertiesService.getScriptProperties();
  let secret = properties.getProperty("SECRET");
  if (!secret) {
    secret = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
    properties.setProperty("SECRET", secret);
  }
  MailApp.sendEmail({ to: RECIPIENT, name: SENDER_NAME, subject: "Toolsmith feedback: test", body: "This is a test. Feedback from the website will arrive like this." });
  console.log("Test email sent. Secret code for FEEDBACK_SCRIPT_SECRET (keep it private):\n" + secret);
}

/** The website sends each checked message here. */
function doPost(event) {
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("SECRET");
    if (!secret || !EMAIL.test(RECIPIENT)) return answer("setup");

    let mail;
    try {
      mail = JSON.parse(event.postData.contents);
    } catch (error) {
      return answer("request");
    }
    if (!mail || mail.secret !== secret) return answer("secret");

    const complete = Object.keys(LIMITS).every((key) => typeof mail[key] === "string" && mail[key].trim() && mail[key].length <= LIMITS[key]);
    if (!complete || !EMAIL.test(mail.replyTo) || /[\r\n]/.test(mail.subject)) return answer("request");
    if (MailApp.getRemainingDailyQuota() < 1) return answer("quota");

    MailApp.sendEmail({ to: RECIPIENT, name: SENDER_NAME, replyTo: mail.replyTo, subject: mail.subject, body: mail.text, htmlBody: mail.html });
    return answer();
  } catch (error) {
    // Nothing about the message is written to a log.
    return answer("failed");
  }
}

/** Open the web app address in a browser: {"status":"ready"} means that it is published and set up. */
function doGet() {
  const ready = PropertiesService.getScriptProperties().getProperty("SECRET") && EMAIL.test(RECIPIENT);
  return json({ status: ready ? "ready" : "setup" });
}

/** {"ok":true} only after Google has taken the email. Otherwise {"ok":false,"reason":"..."}. */
function answer(reason) {
  return json(reason ? { ok: false, reason: reason } : { ok: true });
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
