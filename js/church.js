/**
 * CHURCH: the one place this church's own facts are written.
 *
 * Every page reads these. To set the Studio up for another church, change this
 * file and nothing else has to know. Nothing private belongs here: this file is
 * public, like the rest of the site. Keys and tokens stay in the browser.
 *
 *   name         the church's name as it is written
 *   pastor       who preaches when nobody else is named
 *   repo         the GitHub repository the Studio saves to (owner/name)
 *   site         where this site is served, no https:// and no slash at the end
 *   app          the church app, no https://. The Studio reads the weekly memory passage from it
 *   timeZone     the church's clock. "Today" and "Sunday" are worked out here, not on the phone
 *   serviceTime  when the service starts, 24 hour, like 10:30
 *   bible        the translation a reading starts on when the church's key has it
 *   room         the code the phone remote and the stream listen on
 *   ccli         the license numbers shown on the last slide of every song (STRICT RULE, never drop it)
 *   tvCodes      the QR codes on the TV before and after the service: the words under each and its picture
 */
window.CHURCH = {
  name: 'Legacy Bible Church',
  pastor: 'Todd Barnett',
  repo: 'legacybiblechurch/worship',
  site: 'worship.legacybiblechurch.com',
  app: 'app.legacybiblechurch.com',
  timeZone: 'America/Los_Angeles',
  serviceTime: '10:30',
  bible: 'NASB',
  room: 'LEGACY',
  // bought 2026-12-18, renew each December. Change the numbers here only.
  ccli: { license: '23579942', streaming: '23579928' },
  tvCodes: [
    { label: 'Stay in touch', img: 'images/qr-connect.svg' },     // the contact form in Planning Center
    { label: 'Give', img: 'images/qr-give.svg?v=2' },             // the site's /give page. NOT the raw Zelle code: banks like USAA cannot open it yet
    { label: 'Worship guide', img: 'images/qr-guide.svg' }        // the site's /guide page
  ]
};
