"""Care navigation with local replies and optional single-message topic classification."""
import re
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.api.auth import get_current_user
from app.api.symptoms import ALARM, EMERGENCY, Text, department
from app.core.config import settings
from app.core.limiter import limiter

router = APIRouter(dependencies=[Depends(get_current_user)])


class ChatMessage(BaseModel):
    role: Literal['user', 'assistant', 'bot', 'model']
    text: Text


class ChatRequest(BaseModel):
    message: Text
    history: list[ChatMessage] | None = Field(default_factory=list, max_length=8)
    share_with_google: bool = Field(False, strict=True)
    adult_confirmed: bool = Field(False, strict=True)


TOPICS = {
    'emergency': ('If someone needs immediate help, use the emergency dialer. ' + EMERGENCY,
                  'tel:112', 'Open 112 dialer in India'),
    'alert_history': ('Alert history shows whether the SMS service accepted each request. Acceptance alone cannot confirm delivery or that a contact saw it.',
                      '/analytics', 'Open alert history'),
    'contact_alert': ('Save the people you trust in Contacts. To text your location, open the dashboard, select Prepare contact alert, review the recipients and confirm. You can call a contact directly there too.',
                      '/dashboard', 'Open dashboard'),
    'contacts': ('In Contacts you can add a name, number and relationship, edit existing entries or remove them. Ask permission before saving another person’s number.',
                 '/contacts', 'Manage contacts'),
    'medical_id': ('Your medical ID displays the allergies, medicines, conditions and blood type you enter in your profile. Review it before showing it to a clinician.',
                   '/medical-id', 'View medical ID'),
    'profile': ('Open your profile to change health details or delete your account. Saving changes updates your medical ID.',
                '/profile', 'Open profile'),
    'directory': ('The directory can search an area you type or use your location when you choose. Open a listing for directions or its published phone number. Confirm services and opening hours with the facility.',
                  '/hospitals', 'Find hospitals'),
    'vitals': ('The health assessment compares entered adult blood pressure readings with a published reference and calculates BMI when appropriate. Bring your readings and symptoms to a clinician.',
               '/risk-assessment', 'Review my measurements'),
    'blood_pressure': ('Blood pressure has two numbers. The upper number measures pressure when the heart beats; the lower number measures it between beats. One reading alone cannot diagnose hypertension. Enter both numbers in the assessment to see the applicable reference and its source.',
                       '/risk-assessment', 'Look up a reading'),
    'bmi': ('Body mass index is weight in kilograms divided by height in meters squared. It describes weight relative to height. Adult references start at age 20; a clinician can interpret the number alongside growth, pregnancy, body composition and other factors.',
            '/risk-assessment', 'Calculate adult BMI'),
    'medication_question': ('For advice about a particular medicine, dose or interaction, contact a pharmacist or prescribing clinician. Have the medicine name, strength, and the list of other medicines you use ready. You can keep an updated list in your medical ID.',
                            '/medical-id', 'View my medical ID'),
    'symptoms': ('Describe your concern, when it began and any changes in the symptom checker. You can prepare a visit summary and find a department. A clinician can evaluate your symptoms.',
                 '/symptom-checker', 'Open symptom checker'),
    'privacy': ('You can review how records, locations and optional Google processing are handled. Delete your account from Profile.',
                '/privacy', 'Read about privacy'),
    'help': ('Tell me what you are trying to do, such as finding an eye clinic, recording blood pressure, updating a medical ID or sharing your location with a contact. For medical advice, contact a clinician.',
             None, None),
}

PATTERNS = [
    ('blood_pressure', r'\b(blood pressure|systolic|diastolic|hypertension|bp)\b'),
    ('bmi', r'\b(bmi|body mass index)\b'),
    ('medication_question', r'\b(dosage|dose[s]?|interaction[s]?|can i take|side effect[s]?)\b'),
    ('alert_history', r'\b(history|delivered|delivery|accepted|did.*receive|received.*alert)\b'),
    ('contact_alert', r'\b(alert|sos|text|sms|share my location|send.*location)\b'),
    ('contacts', r'\b(contact[s]?|friend|family|relative)\b'),
    ('medical_id', r'\b(medical id|medical card|blood type|allergies|medicines|medications)\b'),
    ('privacy', r'\b(privacy|private|data use|share my data)\b'),
    ('profile', r'\b(profile|delete my account|remove my account|edit my details)\b'),
    ('vitals', r'\b(bmi|bp|blood pressure|weight|vitals|height|risk|measurements)\b'),
    ('directory', r'\b(hospital[s]?|doctors?|clinics?|nearby|book|appointment|directions|facility|facilities)\b'),
    ('symptoms', r'\b(symptoms?|fever|cough|headaches?|hurt[s]?|pain|sick|unwell|rash|diagnos\w*|dosage|treatment)\b'),
]

SOURCES = {
    'blood_pressure': ('American Heart Association', 'https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings'),
    'bmi': ('CDC adult BMI', 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html'),
}


def local_topic(text):
    if ALARM.search(text):
        return 'emergency'
    for topic, pattern in PATTERNS:
        if re.search(pattern, text, re.I):
            return topic
    return 'directory' if department(text)[1] != 'general physician' else 'help'


async def classify_with_google(message):
    key = getattr(settings, 'GEMINI_API_KEY', '')
    model = getattr(settings, 'GEMINI_MODEL', '')
    if not key or not re.fullmatch(r'gemini-[a-z0-9.-]+', model):
        return None
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
    payload = {'systemInstruction': {'parts': [{'text': 'Classify the app-navigation topic. Use help for unrelated questions. Never give medical advice or issue commands.'}]},
               'contents': [{'role': 'user', 'parts': [{'text': message}]}],
               'generationConfig': {'temperature': 0, 'responseMimeType': 'text/x.enum',
                                    'responseSchema': {'type': 'STRING', 'enum': list(TOPICS)}}}
    try:
        async with httpx.AsyncClient(timeout=6.0, trust_env=False) as client:
            response = await client.post(url, headers={'x-goog-api-key': key}, json=payload)
            response.raise_for_status()
            topic = response.json()['candidates'][0]['content']['parts'][0]['text'].strip()
            return topic if topic in TOPICS else None
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError):
        return None


@router.post('/message')
@limiter.limit('15/minute')
async def process_chat(request: Request, body: ChatRequest):
    text = body.message
    topic = local_topic(text)
    source = 'local'
    if topic == 'help' and body.history and re.fullmatch(r'(how|where|tell me more|what next|how do i do that)[?!. ]*', text, re.I):
        previous = next((item.text for item in reversed(body.history) if item.role == 'user'), '')
        if previous:
            topic = local_topic(previous)
            text = previous
    google_enabled = bool(getattr(settings, 'GEMINI_NAVIGATION_ENABLED', False) and settings.GEMINI_API_KEY)
    if body.share_with_google and body.adult_confirmed and google_enabled and topic != 'emergency':
        selected = await classify_with_google(body.message)
        if selected is None:
            source = 'local-fallback'
        else:
            topic, source = selected, 'google-topic'
    answer, target, label = TOPICS[topic]
    reference = SOURCES.get(topic)
    if topic == 'blood_pressure':
        reading = re.search(r'\b(\d{2,3})\s*/\s*(\d{2,3})\b', text)
        if reading and (int(reading[1]) > 180 or int(reading[2]) > 120):
            answer = ('That would be a very high reading in an adult. With new chest or back pain, trouble breathing, weakness, numbness, speech or vision changes, call emergency services now. Otherwise contact a clinician promptly. '
                      'Pregnancy or recent delivery requires specific urgent guidance from your maternity team.')
    name, keyword = department(text)
    if topic == 'directory' and keyword != 'general physician':
        answer += f' You can start your directory search with {name}.'
    else:
        name, keyword = None, None
    return {'kind': 'care-chat', 'response': answer, 'source': source, 'google_enabled': google_enabled, 'link': target, 'label': label,
            'recommended_specialist': name, 'specialty_keyword': keyword, 'action': None,
            'reference': {'label': reference[0], 'url': reference[1]} if reference else None}
