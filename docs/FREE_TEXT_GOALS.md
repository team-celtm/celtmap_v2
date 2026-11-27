# Free-text goals and resume intake

The existing resume card opens the file picker when clicked outside its goal input, including its blank padding. Enter/Space work on the focused card. PDF, DOCX and TXT are accepted up to 10 MB. Upload, goal interpretation and extraction have explicit loading states; repeated submissions are disabled while saving. Failures leave the selected goal intact and show an error.

Career goal is now free text. On first evidence submission after editing it, /api/career-goal asks the configured AI provider to interpret the intended career and correct clear spelling mistakes. Original wording, normalized title, interpretation note and pilot capability targets are persisted per student in profiles.career_goal_profile (migration 009), not added to the shared career catalog. The response displays the interpreted title. Repeated unchanged goals reuse the saved interpretation.

Student readiness, institution readings and passport data use the personal targets. These are AI-suggested pilot learning targets, not validated industry requirements. Ambiguous/out-of-scope goals retain their text without invented targets. If AI fails, the goal is saved and evidence can still be uploaded, while career fit is pending. Existing scores stay deterministic and based on recorded evidence; AI interprets the goal, not assessment answers or grades.

No new provider key is required; uses the existing private backend OpenAI configuration and daily institution request cap.
