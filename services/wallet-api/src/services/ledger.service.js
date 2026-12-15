const { LedgerEntry } = require('../models')

/**
 * Enregistre les 2 écritures comptables (DEBIT + CREDIT) d'un dépôt.
 * L'argent arrive de l'extérieur (compte technique SYSTEM_FLOAT débité)
 * vers le wallet du client (USER_WALLET crédité).
 */

