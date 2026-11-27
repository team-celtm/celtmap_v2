import re

with open('frontend/src/pages/SuperAdminPage.tsx', 'r', encoding='utf-8') as f:
    text = f.read()

# Find the Section 5 block
match = re.search(r'(\s*{\/\* 5\. SOVEREIGN QUESTION BANK & INGESTION NODE \*\/[\s\S]*?<\/section>)', text)
if match:
    sec5_code = match.group(1)
    # Remove all occurrences of Section 5
    cleaned = text.replace(sec5_code, "")
    
    # Target insertion: right after the closing of section 4:
    target = """                  )}
                </div>
              )}
            </section>
          </div>"""

    replacement = f"""                  )}}
                </div>
              )}}
            </section>

{sec5_code}
          </div>"""

    if target in cleaned:
        cleaned = cleaned.replace(target, replacement)
        with open('frontend/src/pages/SuperAdminPage.tsx', 'w', encoding='utf-8') as f:
            f.write(cleaned)
        print("Successfully cleaned and inserted Section 5 exactly once!")
    else:
        print("Target not found in cleaned text!")
else:
    print("sec5_code not found!")
