# Forms

A Kumi site is plain files with no server, so a form cannot email you by itself. Something has to receive the answers. The **Form** element offers four ways:

| Send to                 | What you need                  | Notes                                                                                                                                                      |
| ----------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formspree               | A free account and the form ID | A form service that emails you each answer.                                                                                                                |
| Web3Forms               | A free access key              | Same idea. The key is meant to be public.                                                                                                                  |
| An address of my own    | An `https://` address          | Your own handler or serverless function. It receives a normal form post. For "send without leaving the page" it must allow requests from your site (CORS). |
| The visitor's email app | Your email address             | Opens the visitor's mail program. Least reliable: many people have none set up.                                                                            |

## Building one

Add a **Form** element (Basic group). It starts with Name, Email, Message and a Send button. Inside a Form you can put anything (headings, text, dividers, columns), and the **Form fields** group appears at the bottom of the element chooser: Text field (text, email, phone, web address, number, date, time), Text area, Dropdown, Choose one, Choose several, Checkbox, Hidden value and Submit button.

- **Required**, length limits, number/date ranges and patterns are checked in the browser before anything is sent. Without JavaScript the browser's own checks still apply.
- Every field needs a **label**. Use "Hide the label visually" for a design without visible labels. Screen readers still read it.
- **Placeholder** is for an example, never the label.
- Spam checks, none needing an account: a hidden trap field (on by default). A speed check that turns back answers sent within 3 seconds of the page loading (on by default). And an optional question such as "What is 3 + 4?". These stop bulk bots, not a determined one, since the page is readable. For more, use the service's own spam settings.
- After sending, the visitor sees your **thank-you message** in place, or goes to a page you choose.

## Privacy

A form sends what visitors type to the service you chose. Name that service in your privacy policy. The pre-publish check lists where each form sends its answers.

## Google Forms and other embeds

Paste the embed code into an **HTML** element instead. Not built in: file uploads, conditional fields, multi-step forms, automatic replies. A CAPTCHA is built in for Web3Forms only (hCaptcha, in the Form's settings).
