"""Authenticated, ephemeral care navigation and measurement references."""
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.api.auth import get_current_user

router = APIRouter(dependencies=[Depends(get_current_user)])
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
EMERGENCY = ('If you have chest pain now, severe difficulty breathing, sudden facial or arm weakness, '
             'trouble speaking, or think this is an emergency, call 112 in India or your local emergency number now.')
ALARM = re.compile(r"\b(chest (?:pain|pressure|tightness)|pain in (?:my |the )?chest|heart attack|stroke|"
                   r"can(?:not|'t|’t) breathe|can barely breathe|shortness of breath|severe (?:trouble|difficulty) breathing|"
                   r"gasping|choking|slurred speech|face droop(?:ing)?|sudden (?:weakness|numbness|loss of vision)|"
                   r"unconscious|unresponsive|severe bleeding|ambulance|medical emergency|an emergency|emergency help)\b", re.I)
DEPARTMENTS = [
    ('Dermatology', 'dermatology', r'skin|rash|acne|eczema|dermatolog\w*'),
    ('Eye care', 'ophthalmology', r'eyes?|ophthalmolog\w*'),
    ('Dental care', 'dentist', r'tooth|toothache|teeth|gums?|dent\w*'),
    ('Ear, nose and throat', 'ENT', r'ears?|hearing|sinus|tonsil\w*|ent'),
    ('Orthopedics', 'orthopedics', r'knees?|joints?|shoulders?|bones?|orthop\w*'),
    ('Digestive health', 'gastroenterology', r'stomach|digestion|digestive|abdominal|gastroenterolog\w*'),
    ('Neurology', 'neurology', r'neurolog\w*|migraine[s]?'),
    ('Heart care', 'cardiology', r'cardiolog\w*|cardiac checkup'),
    ('Respiratory care', 'pulmonology', r'pulmonolog\w*|respiratory clinic|asthma review'),
    ('Maternity and gynecology', 'gynecology', r'pregnan\w*|menstru\w*|gynec\w*|gynaec\w*'),
    ('Pediatrics', 'pediatrics', r'baby|infant|child|toddler|pediatr\w*|paediatr\w*'),
]


def department(text, age_group=None):
    if age_group in ('infant', 'toddler', 'child'):
        return 'Pediatrics', 'pediatrics'
    for name, keyword, pattern in DEPARTMENTS:
        if re.search(r'\b(?:' + pattern + r')\b', text, flags=re.I):
            return name, keyword
    return 'Primary care', 'general physician'


class SymptomRequest(BaseModel):
    symptoms_text: Text
    duration: Short | None = None
    pain_level: int | None = Field(None, ge=0, le=10)
    fever: bool | None = None
    age_group: Short | None = None
    existing_conditions: Annotated[str, StringConstraints(max_length=500)] | None = None


@router.post('/check')
async def check_symptoms(data: SymptomRequest):
    urgent = bool(ALARM.search(data.symptoms_text))
    name, keyword = department(data.symptoms_text, data.age_group)
    if urgent:
        name, keyword = 'Emergency services', 'hospital'
    notes = [data.symptoms_text]
    if data.duration:
        notes.append('Duration reported: ' + data.duration)
    if data.pain_level is not None:
        notes.append(f'Pain reported: {data.pain_level}/10')
    if data.fever is not None:
        notes.append('Fever reported' if data.fever else 'No fever reported')
    if data.existing_conditions:
        notes.append('Relevant history reported: ' + data.existing_conditions)
    return {'kind': 'symptom-navigation', 'urgent': urgent, 'recommended_specialist': name,
            'specialty_keyword': keyword, 'possible_conditions': [], 'visit_summary': notes,
            'guidance': EMERGENCY if urgent else f'{name} is a directory starting point for the concern you entered. A clinician can assess it and advise on the right service.',
            'disclaimer': 'Text matching cannot determine the cause or urgency of symptoms.'}


class RiskRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    age: int | None = Field(None, ge=0, le=130)
    weight: float | None = Field(None, gt=0, le=750)
    height: float | None = Field(None, gt=0, le=280)
    systolic: int | None = Field(None, gt=0, le=400)
    diastolic: int | None = Field(None, gt=0, le=300)
    symptoms: list[Short] = Field(default_factory=list, max_length=15)
    smoke: bool = False
    diabetes: bool = False
    pregnancy: Literal['no', 'pregnant-or-postpartum', 'unspecified'] = 'unspecified'


def pressure_range(systolic, diastolic):
    if systolic > 180 or diastolic > 120:
        return 'Severe range', 'Contact a clinician promptly. If there are no new or concerning symptoms, take another reading after at least one minute. With chest or back pain, breathlessness, weakness, numbness, vision or speech changes, call emergency services now.'
    if systolic >= 140 or diastolic >= 90:
        return 'Stage 2 high blood pressure range', 'Contact your clinician to review this reading and agree on next steps.'
    if systolic >= 130 or diastolic >= 80:
        return 'Stage 1 high blood pressure range', 'Keep a record of your readings and discuss them with your clinician.'
    if systolic < 90 or diastolic < 60:
        return 'A low reading', 'Contact a clinician if you feel dizzy, faint or unwell, or these readings are unusual for you.'
    if systolic >= 120:
        return 'Elevated range', 'Record your readings and discuss the pattern with your clinician.'
    return 'Within the usual adult reference range', 'A measurement describes blood pressure at one moment. Symptoms may still need assessment.'


@router.post('/risk-assess')
async def assess_measurements(data: RiskRequest):
    has_bp = data.systolic is not None or data.diastolic is not None
    has_size = data.weight is not None or data.height is not None
    if has_bp and (data.systolic is None or data.diastolic is None or data.systolic <= data.diastolic):
        raise HTTPException(422, 'Enter both blood pressure values. The upper number should be higher than the lower number.')
    if has_size and (data.height is None or data.weight is None):
        raise HTTPException(422, 'Enter both height in centimeters and weight in kilograms.')
    if not (has_bp or has_size or any(data.symptoms) or data.smoke or data.diabetes):
        raise HTTPException(422, 'Enter a measurement, symptom or health factor to review.')
    urgent = bool(ALARM.search(' '.join(data.symptoms)))
    factors = []
    bp = None
    bmi = None
    if has_bp:
        label, guidance = 'Clinician interpretation needed', 'Age and pregnancy or postpartum status affect interpretation. Ask your care team about this reading.'
        if data.age is not None and data.age >= 18 and data.pregnancy == 'no':
            label, guidance = pressure_range(data.systolic, data.diastolic)
            if label == 'Severe range' and any(s.strip() for s in data.symptoms):
                guidance = 'With this reading and new chest or back pain, breathing trouble, weakness, numbness, changes in vision or difficulty speaking, call emergency services now. For other symptoms, contact a clinician promptly.'
        elif data.pregnancy == 'pregnant-or-postpartum':
            guidance = 'Pregnancy and the year after delivery need specific assessment. Contact your maternity team about this reading. Seek immediate care for severe headache, trouble breathing, chest pain, vision changes or other urgent warning signs.'
            if data.systolic >= 160 or data.diastolic >= 110:
                label = 'Prompt maternity assessment needed'
                guidance = 'Contact maternity triage or emergency care immediately about this reading. If you have urgent warning signs, call emergency services now.'
        bp = {'systolic': data.systolic, 'diastolic': data.diastolic, 'range': label, 'guidance': guidance}
    if has_size:
        if data.age is not None and data.age >= 20 and data.pregnancy == 'no':
            value = data.weight / ((data.height / 100) ** 2)
            bmi = round(value, 2)
            factors.append('BMI compares weight and height. A clinician can interpret it alongside your history and body composition.')
        else:
            factors.append('Adult BMI guidance applies from age 20. Children and teens need age-specific growth charts; pregnancy or recent delivery needs individual guidance.')
    if data.smoke:
        factors.append('You reported smoking. Ask your clinician about support for stopping.')
    if data.diabetes:
        factors.append('You reported diabetes. Bring your current care plan and medicines to your visit.')
    return {'kind': 'measurement-reference', 'urgent': urgent, 'guidance': EMERGENCY if urgent else None,
            'blood_pressure': bp, 'bmi': bmi, 'factors': factors, 'symptoms': data.symptoms,
            'recommended_specialist': 'Emergency services' if urgent else 'Primary care',
            'specialty_keyword': 'hospital' if urgent else 'general physician',
            'disclaimer': 'These references describe individual measurements. They cannot estimate your personal disease risk.'}
