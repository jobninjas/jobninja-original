(function () {
    // Enhanced Autofill Engine V2 - Two-phase smart autofill
    // Phase 1: Scan all fields and classify
    // Phase 2: Fill all fields rapidly with progress feedback

    class AutofillEngineV2 {
        constructor() {
            this.fields = [];
            this.classified = [];
            this.userData = null;
            this.totalFields = 0;
            this.filledCount = 0;
        }

        // Main entry point for autofill
        async performAutofill(userData) {
            this.userData = userData;
            this.fields = [];
            this.classified = [];
            this.filledCount = 0;

            console.log('[jobNinjas AutofillV2] Starting two-phase autofill...');

            // PHASE 1: Scan all fields
            await this.scanPhase();

            // Send scan results to extension panel
            chrome.runtime.sendMessage({
                type: 'AUTOFILL_SCAN_COMPLETE',
                total: this.classified.length,
                fields: this.classified.map(f => ({ id: f.id, label: f.label, type: f.type }))
            });

            // Small delay for better UX (shows scan results)
            await this.sleep(500);

            // PHASE 2: Fill all fields
            await this.fillPhase();

            console.log(`[jobNinjas AutofillV2] Completed! Filled ${this.filledCount}/${this.classified.length} fields`);

            return {
                total: this.classified.length,
                filled: this.filledCount,
                labels: this.classified.filter(f => f.filled).map(f => f.label)
            };
        }

        // PHASE 1: Scan and classify all form fields
        async scanPhase() {
            console.log('[jobNinjas AutofillV2] Phase 1: Scanning fields...');
            this.filledCount = 0; // Reset filled count for new scan

            // Get all potential form fields, including ARIA roles
            const inputs = document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea, [role="combobox"], [role="textbox"], [role="checkbox"], [role="radio"], [role="listbox"]');

            for (let i = 0; i < inputs.length; i++) {
                const input = inputs[i];
                if (this.isVisible(input) && !input.disabled && !input.readOnly) {
                    const context = this.getFieldContext(input);
                    const type = this.classifyField(context, input);
                    const label = this.extractLabel(input);

                    // Check if already filled
                    const alreadyFilled = !this.isEmpty(input);

                    const fieldObj = {
                        id: `field_${i}_${Date.now()}`,
                        element: input,
                        context,
                        type,
                        label: label || type || 'Unknown Field',
                        filled: alreadyFilled
                    };

                    this.classified.push(fieldObj);

                    if (alreadyFilled) {
                        this.filledCount++;
                        // Immediate notification for already filled fields
                        chrome.runtime.sendMessage({
                            type: 'FIELD_FILLED',
                            id: fieldObj.id,
                            label: fieldObj.label,
                            fieldType: fieldObj.type,
                            isPreFilled: true
                        });
                    }
                }
            }

            console.log(`[jobNinjas AutofillV2] Scan complete: Found ${this.classified.length} fields (${this.filledCount} pre-filled)`);
            this.totalFields = this.classified.length;
        }

        // PHASE 2: Fill all classified fields
        async fillPhase() {
            console.log('[jobNinjas AutofillV2] Phase 2: Filling fields...');

            for (const field of this.classified) {
                let value = this.getValueForField(field.type);

                // Handle Smart Answers for open-ended questions OR unknown fields with labels
                const shouldSmartAnswer = (field.type === 'smartAnswer') ||
                    (field.type === 'unknown' && field.label && field.label.length > 3 && !field.element.value);

                if (shouldSmartAnswer && this.userData && this.userData.token) {
                    console.log(`[jobNinjas] Requesting smart answer for: ${field.label}`);

                    // Indicate activity in the field
                    if (field.element.tagName === 'INPUT' || field.element.tagName === 'TEXTAREA') {
                        field.element.placeholder = "Generating AI answer...";
                    }

                    const answer = await this.generateSmartAnswer(field.label || field.context, this.userData.resume_text || "Resume details not available");
                    if (answer) {
                        value = answer;
                    }
                }

                if (value) {
                    const success = await this.fillField(field.element, value, field.type);

                    // Verification Step: Small delay to let UI frameworks update state
                    await this.sleep(150);

                    if (success) {
                        // Double check the state for checkboxes
                        const isTrulyFilled = this.verifyFieldState(field.element, value, field.type);

                        if (isTrulyFilled) {
                            field.filled = true;
                            this.filledCount++;

                            // Send progress update to side panel and sidebar
                            chrome.runtime.sendMessage({
                                type: 'FIELD_FILLED',
                                id: field.id,
                                label: field.label,
                                fieldType: field.type,
                                progress: Math.round((this.filledCount / this.totalFields) * 100)
                            });
                        }
                    }
                }
            }
        }

        // Verify if a field was actually filled correctly (post-fill validation)
        verifyFieldState(element, expectedValue, type) {
            if (element.type === 'checkbox' || element.type === 'radio') {
                return element.checked;
            }
            if (element.tagName === 'SELECT') {
                return element.selectedIndex !== -1;
            }
            return element.value && element.value.length > 0;
        }

        async generateSmartAnswer(question, context) {
            return new Promise((resolve) => {
                chrome.runtime.sendMessage({
                    type: 'GENERATE_SMART_ANSWER',
                    payload: {
                        question,
                        context, // Can be null, backend has context
                        token: this.userData.token
                    }
                }, (response) => {
                    if (chrome.runtime.lastError || !response || !response.success) {
                        console.warn('Smart answer generation failed', response?.error);
                        resolve(null);
                    } else {
                        resolve(response.answer);
                    }
                });
            });
        }

        // Classify field based on context and attributes
        classifyField(context, element) {
            const ctx = context.toLowerCase();
            const tagName = element.tagName.toLowerCase();
            const type = element.type?.toLowerCase();

            // Consent & Communications (High Priority for checkboxes/radios)
            const isCheckable = type === 'checkbox' || type === 'radio' || element.getAttribute('role') === 'checkbox';
            if (isCheckable && this.matchesKeywords(ctx, ['consent', 'agree', 'opt-in', 'messaging', 'communication', 'sms', 'email', 'whatsapp', 'receive updates', 'subscribe', 'notifications', 'marketing', 'terms and conditions', 'privacy'])) return 'consent';

            // Personal Information
            if (this.matchesKeywords(ctx, ['first name', 'given name', 'firstname', 'fname', 'legalnamefirstname'])) return 'firstName';
            if (this.matchesKeywords(ctx, ['middle name', 'middlename', 'mname'])) return 'middleName';
            if (this.matchesKeywords(ctx, ['last name', 'surname', 'lastname', 'lname', 'family name', 'legalnamelastname'])) return 'lastName';
            if (this.matchesKeywords(ctx, ['full name', 'your name', 'applicant name']) && !ctx.includes('first') && !ctx.includes('last')) return 'fullName';

            // Contact
            if (this.matchesKeywords(ctx, ['email', 'e-mail', 'emailaddress', 'email address'])) return 'email';
            if (this.matchesKeywords(ctx, ['phone', 'mobile', 'telephone', 'cell', 'contact number', 'phonenumber', 'device type', 'area code', 'phone code'])) return 'phone';

            // Address
            if (this.matchesKeywords(ctx, ['address line 1', 'street address', 'address1', 'addressline1', 'mailing address'])) return 'addressLine1';
            if (this.matchesKeywords(ctx, ['address line 2', 'address2', 'addressline2', 'apt', 'suite', 'unit'])) return 'addressLine2';
            if (/city|town|municipality/i.test(ctx)) return 'city';
            if (/state|province|region|state\/province/i.test(ctx)) return 'state';
            if (this.matchesKeywords(ctx, ['zip', 'postal', 'zipcode', 'postcode', 'postal code'])) return 'zip';
            if (this.matchesKeywords(ctx, ['country'])) return 'country';

            // Professional URLs
            if (this.matchesKeywords(ctx, ['linkedin', 'linked-in', 'linkedin url', 'linkedin profile'])) return 'linkedin';
            if (this.matchesKeywords(ctx, ['github', 'git hub', 'github url', 'github profile'])) return 'github';
            if (this.matchesKeywords(ctx, ['portfolio', 'website', 'personal website', 'portfolio url', 'personal link'])) return 'portfolio';

            // Work Authorization
            if (this.matchesKeywords(ctx, ['authorized', 'authorization', 'legally authorized', 'work authorization', 'eligible to work'])) return 'workAuthorization';
            if (this.matchesKeywords(ctx, ['sponsorship', 'visa sponsorship', 'require sponsorship', 'require visa'])) return 'sponsorship';
            if (this.matchesKeywords(ctx, ['sponsorship future', 'future sponsorship', 'will you require sponsorship'])) return 'sponsorshipFuture';

            // Education
            if (this.matchesKeywords(ctx, ['university', 'college', 'school name', 'institution'])) return 'school';
            if (this.matchesKeywords(ctx, ['degree', 'education level', 'highest degree'])) return 'degree';
            if (this.matchesKeywords(ctx, ['major', 'field of study', 'area of study'])) return 'major';
            if (this.matchesKeywords(ctx, ['gpa', 'grade point'])) return 'gpa';
            if (this.matchesKeywords(ctx, ['graduation', 'graduation date', 'completion date', 'graduated'])) return 'graduationDate';

            // Employment
            if (this.matchesKeywords(ctx, ['current company', 'employer', 'current employer', 'present company', 'previous company'])) return 'currentCompany';
            if (this.matchesKeywords(ctx, ['job title', 'current title', 'position', 'latest title', 'present title'])) return 'currentTitle';
            if (this.matchesKeywords(ctx, ['years of experience', 'experience years', 'total experience', 'work experience', 'years of work', 'total years'])) return 'yearsExperience';

            // Salaries
            if (this.matchesKeywords(ctx, ['current salary', 'current compensation', 'current annual', 'present salary'])) return 'currentSalary';
            if (this.matchesKeywords(ctx, ['expected salary', 'desired salary', 'salary expectation', 'expected annual', 'compensation expectation'])) return 'expectedSalary';

            // Work Mode / Availability
            if (this.matchesKeywords(ctx, ['onsite', 'on-site', 'in-office', 'work on site'])) return 'onsite';
            if (this.matchesKeywords(ctx, ['hybrid', 'flexible work'])) return 'hybrid';
            if (this.matchesKeywords(ctx, ['remote', 'work from home', 'wfh', 'telecommute'])) return 'remote';
            if (this.matchesKeywords(ctx, ['notice period', 'availability', 'earliest start'])) return 'availability';

            // Specific UI fields from screenshot
            if (this.matchesKeywords(ctx, ['partnered jobs', 'partner jobs'])) return 'partneredJobs';
            if (this.matchesKeywords(ctx, ['salary available', 'show salary'])) return 'salaryAvailable';
            if (this.matchesKeywords(ctx, ['job function', 'role function', 'category', 'department'])) return 'jobFunction';
            if (this.matchesKeywords(ctx, ['search location', 'preferred location', 'target city'])) return 'searchLocation';

            // Resume/Cover Letter
            if (type === 'file' && this.matchesKeywords(ctx, ['resume', 'cv', 'curriculum vitae'])) return 'resumeUpload';
            if (type === 'file' && this.matchesKeywords(ctx, ['cover letter'])) return 'coverLetterUpload';

            // Long text fields
            if (tagName === 'textarea') {
                if (this.matchesKeywords(ctx, ['summary', 'about you', 'professional summary', 'bio', 'objective', 'describe yourself', 'introduction'])) return 'summary';
                if (this.matchesKeywords(ctx, ['cover letter', 'additional information', 'anything else', 'comments'])) return 'coverLetter';
            }

            // EEO fields
            if (this.matchesKeywords(ctx, ['gender', 'sex', 'identity'])) return 'gender';
            if (this.matchesKeywords(ctx, ['race', 'ethnicity', 'hispanic', 'origin'])) return 'race';
            if (this.matchesKeywords(ctx, ['veteran', 'military', 'protected veteran'])) return 'veteran';
            if (this.matchesKeywords(ctx, ['disability', 'disabled', 'impairment'])) return 'disability';

            // Smart Question Detection (Open-ended)
            const questionKeywords = ['describe', 'explain', 'why', 'tell us', 'what is', 'elaborate', 'please share', 'motivation', 'anything else', 'how did you'];
            if ((tagName === 'textarea' || type === 'text') && !type.includes('date') && !type.includes('email')) {
                if (ctx.includes('?') || this.matchesKeywords(ctx, questionKeywords) || ctx.length > 50) {
                    return 'smartAnswer';
                }
            }

            return 'unknown';
        }

        // Get value from userData for a specific field type
        getValueForField(type) {
            const u = this.userData;
            if (!u) return null;

            // Normalize data - handle cases where data might be nested or direct
            const profile = u.profile || u;
            const person = profile.person || profile;
            const address = profile.address || {};
            const preferences = profile.preferences || profile.job_search_preferences || {};
            const sensitive = profile.sensitive || profile.eeo || {};

            // Helper for case-insensitive lookup
            const getVal = (obj, ...keys) => {
                if (!obj) return null;
                for (const key of keys) {
                    // Try exact
                    if (obj[key]) return obj[key];
                    // Try lowercase
                    const found = Object.keys(obj).find(k => k.toLowerCase() === key.toLowerCase());
                    if (found && obj[found]) return obj[found];
                }
                return null;
            };

            const mapping = {
                firstName: person.firstName || person.first_name || profile.firstName || this.splitName(profile).first,
                middleName: person.middleName || person.middle_name || profile.middleName,
                lastName: person.lastName || person.last_name || profile.lastName || this.splitName(profile).last,
                fullName: person.fullName || person.full_name || profile.fullName || person.name || profile.name,
                email: person.email || profile.email || person.contact_email,
                phone: person.phone || person.mobile || profile.phone || person.phone_number || person.cellular_number || '9999999999',

                addressLine1: getVal(address, 'line1', 'address_line_1', 'street') || getVal(profile, 'address', 'location', 'address_text') || getVal(person, 'address'),
                addressLine2: getVal(address, 'line2', 'address_line_2', 'apt', 'suite', 'unit'),
                city: getVal(address, 'city') || getVal(profile, 'city', 'town', 'municipality') || getVal(u, 'city') || profile.location?.split(',')[0],
                state: getVal(address, 'state', 'province', 'region', 'state_province') || getVal(profile, 'state') || getVal(u, 'state') || profile.location?.split(',')[1]?.trim(),
                zip: getVal(address, 'zip', 'zip_code', 'postalCode', 'postcode', 'postal_code') || getVal(profile, 'zip'),
                country: getVal(address, 'country', 'country_region') || getVal(profile, 'country') || getVal(u, 'country') || 'India',

                linkedin: person.linkedinUrl || person.linkedin || profile.linkedin || person.social?.linkedin || profile.social?.linkedin,
                github: person.githubUrl || person.github || profile.github || person.social?.github || profile.social?.github,
                portfolio: person.portfolioUrl || person.portfolio || profile.portfolio || person.website || profile.website,

                workAuthorization: preferences.authorized_to_work || profile.work_authorization?.authorized_to_work || 'Yes',
                sponsorship: preferences.requires_sponsorship || profile.work_authorization?.requires_sponsorship_now || 'No',
                sponsorshipFuture: preferences.requires_sponsorship_future || profile.work_authorization?.requires_sponsorship_future || 'No',

                school: (profile.education?.[0]?.school || profile.school || person.education?.[0]?.institution || 'University'),
                degree: (profile.education?.[0]?.degree || profile.degree || 'Bachelor\'s Degree'),
                major: (profile.education?.[0]?.major || profile.major || 'Computer Science'),
                gpa: (profile.education?.[0]?.gpa || profile.gpa || '3.5'),
                graduationDate: (profile.education?.[0]?.graduation_date || profile.graduationDate || '2022-05'),

                currentCompany: (profile.employment_history?.[0]?.company || profile.currentCompany || person.experience?.[0]?.company || 'Current Company'),
                currentTitle: (profile.employment_history?.[0]?.title || profile.currentTitle || person.experience?.[0]?.title || 'Software Engineer'),
                yearsExperience: profile.years_experience || profile.total_experience || person.years_experience || '5',

                currentSalary: preferences.current_salary || profile.current_salary || '100000',
                expectedSalary: preferences.expected_salary || profile.expected_salary || '120000',
                onsite: preferences.work_mode === 'onsite' || preferences.onsite === 'Yes' ? 'Yes' : 'No',
                hybrid: preferences.work_mode === 'hybrid' || preferences.hybrid === 'Yes' ? 'Yes' : 'No',
                remote: preferences.work_mode === 'remote' || preferences.remote === 'Yes' ? 'Yes' : 'No',

                availability: preferences.notice_period || profile.availability || 'Immediately',
                partneredJobs: preferences.partnered_jobs || 'Yes',
                salaryAvailable: preferences.show_salary || 'Yes',
                jobFunction: preferences.job_function || profile.industry || 'Software Engineering',
                searchLocation: preferences.preferred_location || address.city || 'Remote',

                summary: profile.summary || profile.professional_summary || person.summary || profile.bio,
                gender: sensitive.gender || profile.gender || 'Prefer not to say',
                race: sensitive.race || profile.race || sensitive.ethnicity || 'Prefer not to say',
                veteran: sensitive.veteran || profile.veteran || 'No',
                disability: sensitive.disability || profile.disability || 'No',
                consent: 'Yes'
            };

            return mapping[type] || null;
        }

        // Fill a single field with value
        async fillField(element, value, type) {
            if (!value || !element) return false;

            const tagName = element.tagName.toLowerCase();
            const inputType = element.type?.toLowerCase();

            try {
                // Focus element first
                element.focus();

                // Handle select dropdowns and custom dropdowns
                if (tagName === 'select' || element.getAttribute('role') === 'listbox' ||
                    element.getAttribute('role') === 'combobox' || tagName === 'DIV') {
                    const filled = await this.fillSelect(element, value);
                    if (filled) return true;
                }

                // Handle checkboxes and radios
                if (inputType === 'checkbox' || inputType === 'radio' || element.getAttribute('role') === 'checkbox' || element.getAttribute('role') === 'radio') {
                    return this.fillCheckboxRadio(element, value);
                }

                // Handle file inputs (special case)
                if (inputType === 'file') {
                    console.log('[jobNinjas] Skipping file input:', type);
                    return false;
                }

                // Handle contenteditable / ARIA textbox
                if (element.contentEditable === 'true' || element.getAttribute('role') === 'textbox') {
                    element.innerText = String(value);
                    element.dispatchEvent(new Event('input', { bubbles: true }));
                    return true;
                }

                // Standard HTML Value Setter
                const nativeValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
                const nativeTextareaSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;

                if (tagName === 'textarea' && nativeTextareaSetter) {
                    nativeTextareaSetter.call(element, value);
                } else if (tagName === 'input' && nativeValueSetter) {
                    nativeValueSetter.call(element, value);
                } else {
                    element.value = String(value);
                }

                // Dispatch events sequence
                element.dispatchEvent(new Event('input', { bubbles: true }));
                element.dispatchEvent(new Event('change', { bubbles: true }));
                element.dispatchEvent(new Event('blur', { bubbles: true }));

                return true;
            } catch (error) {
                console.error('[jobNinjas] Error filling field:', error);
                return false;
            }
        }

        // Fill select dropdown or custom Dropdown
        async fillSelect(select, value) {
            const valueStr = String(value).toLowerCase();

            // 1. Standard HTML Select
            if (select.tagName === 'SELECT') {
                // Try exact match first
                for (let i = 0; i < select.options.length; i++) {
                    const option = select.options[i];
                    const optionText = option.text.toLowerCase();
                    const optionValue = option.value.toLowerCase();

                    if (optionText === valueStr || optionValue === valueStr) {
                        select.selectedIndex = i;
                        this.dispatchAllEvents(select);
                        return true;
                    }
                }

                // Try partial match
                for (let i = 0; i < select.options.length; i++) {
                    const option = select.options[i];
                    const optionText = option.text.toLowerCase();
                    if (optionText.includes(valueStr) || valueStr.includes(optionText)) {
                        select.selectedIndex = i;
                        this.dispatchAllEvents(select);
                        return true;
                    }
                }
            }

            // 2. Custom/Div-based Dropdowns (Workday, Greenhouse, etc.)
            try {
                select.click(); // Open the menu
                await this.sleep(400); // Wait for animations

                // Look for options in the entire body (portals usually append here)
                const options = Array.from(document.querySelectorAll('div, li, [role="option"]'))
                    .filter(opt => {
                        const text = opt.innerText.toLowerCase();
                        // Match exactly or strong partial for city/state
                        return text === valueStr || (text.includes(valueStr) && text.length < 40);
                    });

                if (options.length > 0) {
                    options[0].click();
                    return true;
                }
            } catch (e) {
                console.warn('[jobNinjas] Custom dropdown fill failed', e);
            }
            return false;
        }

        // Fill checkbox or radio
        async fillCheckboxRadio(element, value) {
            const valueStr = String(value).toLowerCase();
            const elementValue = element.value.toLowerCase();
            const context = this.getFieldContext(element).toLowerCase();

            // SPECIAL CASE: Consent & preferences are almost always 'Yes' for JobNinja users
            const isConsent = this.matchesKeywords(context, ['consent', 'agree', 'opt-in', 'messaging', 'communication', 'sms', 'email', 'whatsapp', 'privacy', 'subscribe', 'terms and conditions', 'receive', 'send']);

            const isTrue = ['yes', 'true', '1', 'on'].includes(valueStr);
            const isFalse = ['no', 'false', '0', 'off'].includes(valueStr);

            const shouldBeChecked = isTrue || isConsent ||
                (context.includes(valueStr) && valueStr.length > 2) ||
                (elementValue.includes(valueStr) && valueStr.length > 2);

            const shouldBeUnchecked = isFalse && !isConsent;

            // Avoid duplicate clicking if already in correct state
            if (shouldBeChecked && element.checked) return true;
            if (shouldBeUnchecked && !element.checked) return true;

            try {
                if (shouldBeChecked) {
                    // Framework friendly: Try clicking label or parent wrapper first
                    const label = element.closest('label') || document.querySelector(`label[for="${element.id}"]`);
                    if (label) {
                        label.click();
                    } else {
                        element.parentElement.click();
                    }

                    // Final verification and manual override for React/Workday
                    if (!element.checked) {
                        element.click();
                        if (!element.checked) element.checked = true;
                    }
                } else if (shouldBeUnchecked) {
                    const label = element.closest('label') || document.querySelector(`label[for="${element.id}"]`);
                    if (label) label.click();
                    else element.click();

                    if (element.checked) element.checked = false;
                }

                this.dispatchAllEvents(element);
                return true;
            } catch (e) {
                console.error('[jobNinjas] Checkbox click failed', e);
                return false;
            }
        }

        // Helper: Get field context (all text associated with field)
        getFieldContext(element) {
            const parts = [];

            // Label
            const label = this.extractLabel(element);
            if (label) parts.push(label);

            // Attributes
            parts.push(element.name || '');
            parts.push(element.id || '');
            parts.push(element.placeholder || '');
            parts.push(element.getAttribute('aria-label') || '');
            parts.push(element.getAttribute('data-automation-id') || '');
            parts.push(element.title || '');

            return parts.join(' ').trim();
        }

        // Helper: Extract label text for field
        extractLabel(element) {
            let labelText = '';

            // 1. Try explicit label
            if (element.id) {
                const label = document.querySelector(`label[for="${element.id}"]`);
                if (label) labelText = label.textContent.trim();
            }

            // 2. Try wrapped label
            if (!labelText) {
                const parentLabel = element.closest('label');
                if (parentLabel) labelText = parentLabel.textContent.trim();
            }

            // 3. Try aria-labelledby
            if (!labelText) {
                const labelledBy = element.getAttribute('aria-labelledby');
                if (labelledBy) {
                    const labelEl = document.getElementById(labelledBy);
                    if (labelEl) labelText = labelEl.textContent.trim();
                }
            }

            // 4. Try robust container-based label (Highly accurate for ATS like Workday)
            if (!labelText || labelText.length < 2) {
                const container = element.closest('div, section, .form-group, .checkbox-container');
                if (container) {
                    // Get the text from the top of the container (usually the title/label)
                    const titleText = container.innerText.split('\n')[0].trim();
                    if (titleText.length > 2 && titleText.length < 100) {
                        labelText = titleText;
                    }

                    // Check for nested spans/labels that act as labels
                    const innerLabel = container.querySelector('span[class*="label"], div[class*="label"], label');
                    if (innerLabel && innerLabel.innerText.length > 1) {
                        labelText = innerLabel.innerText;
                    }
                }
            }

            return labelText.replace('*', '').trim();
        }

        // Helper: Check if element is visible
        isVisible(element) {
            return element.offsetParent !== null &&
                window.getComputedStyle(element).visibility !== 'hidden' &&
                window.getComputedStyle(element).display !== 'none';
        }

        // Helper: Match keywords
        matchesKeywords(text, keywords) {
            return keywords.some(keyword => text.includes(keyword.toLowerCase()));
        }

        // Helper: Split full name into first/last
        splitName(userData) {
            const fullName = userData.person?.fullName || userData.fullName || userData.name || '';
            const parts = fullName.trim().split(/\s+/);
            return {
                first: parts[0] || '',
                last: parts.slice(1).join(' ') || ''
            };
        }

        // Helper: Robust event dispatching for React/Vue/Angular
        dispatchAllEvents(element) {
            const events = [
                new Event('input', { bubbles: true, cancelable: true }),
                new Event('change', { bubbles: true, cancelable: true }),
                new Event('blur', { bubbles: true, cancelable: true })
            ];

            // For React 16+: Trigger native value setter if possible
            if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
                const nativeSetter = Object.getOwnPropertyDescriptor(
                    window.HTMLInputElement.prototype, 'value'
                )?.set || Object.getOwnPropertyDescriptor(
                    window.HTMLTextAreaElement.prototype, 'value'
                )?.set;

                if (nativeSetter) {
                    nativeSetter.call(element, element.value);
                }
            }

            events.forEach(ev => element.dispatchEvent(ev));
        }

        // Helper: Sleep utility
        sleep(ms) {
            return new Promise(resolve => setTimeout(resolve, ms));
        }

        // Helper: Check if a field is empty
        isEmpty(el) {
            if (!el) return true;
            const tagName = el.tagName.toLowerCase();
            const type = el.type?.toLowerCase();
            const value = (el.value || el.innerText || '').trim();

            if (type === 'checkbox' || type === 'radio') {
                return !el.checked;
            }

            if (tagName === 'select') {
                return el.selectedIndex === -1 || value.includes('select') || value === '';
            }

            // Custom dropdowns often have 'Select' text inside
            if (tagName === 'div' || tagName === 'span') {
                return value.toLowerCase().includes('select') || value === '';
            }

            return value === '';
        }
    }

    // Export for use in content.js
    window.AutofillEngineV2 = AutofillEngineV2;
})();
