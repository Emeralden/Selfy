"""Canonical SQLAlchemy / API enums (decoupled from retired legacy ORM tables)."""

from enum import Enum


class Gender(str, Enum):
    MALE = "Male"
    FEMALE = "Female"


class Stage(str, Enum):
    BABY = "Baby"
    TODDLER = "Toddler"
    PRE_SCHOOL = "Pre-School"
    SCHOOL = "School"
    INTERMEDIATE = "Intermediate"
    EXAM_PREP = "Exam-Prep"
    UNIVERSITY = "University"
    ADULT = "Adult"
    ELDER = "Elder"
    PRISON = "Prison"


class MaritalStatus(str, Enum):
    SINGLE = "Single"
    RELATIONSHIP = "In a Relationship"
    MARRIED = "Married"
    DIVORCED = "Divorced"
    WIDOWED = "Widowed"


class InvestmentType(str, Enum):
    GOLD = "gold"
    FIXED_DEPOSIT = "fixed_deposit"
    STOCK = "stock"
    MUTUAL_FUND = "mutual_fund"
    CRYPTO = "crypto"
    BOND = "bond"


class AssetType(str, Enum):
    HOUSE = "house"
    VEHICLE = "vehicle"
    JEWELRY = "jewelry"
    ELECTRONICS = "electronics"


class DebtType(str, Enum):
    STUDENT_LOAN = "student_loan"
    CREDIT_CARD = "credit_card"
    FAMILY_LOAN = "family_loan"
    PERSONAL_LOAN = "personal_loan"
    HOME_LOAN = "home_loan"


class NPCRole(str, Enum):
    FATHER = "Father"
    MOTHER = "Mother"
    SIBLING = "Sibling"
    CHILD = "Child"
    GRANDCHILD = "Grandchild"
    CLASSMATE = "Classmate"
    TEACHER = "Teacher"
    COUSIN = "Rival_Cousin"
    AUNT = "Nosy_Aunt"
    FRIEND = "Friend"
    BEST_FRIEND = "Best_Friend"
    BOYFRIEND = "Boyfriend"
    GIRLFRIEND = "Girlfriend"
    SPOUSE = "Spouse"
    EX = "Ex"
    MOTHER_IN_LAW = "Mother_In_Law"
    BOSS = "Boss"
    COWORKER = "Coworker"
    NIECE_NEPHEW = "Niece_Nephew"
    CELLMATE = "Cellmate"
    RIVAL_INMATE = "Rival_Inmate"
    PRISON_GUARD = "Prison_Guard"
    GHOST = "Ghost"
    ENEMY = "Enemy"
