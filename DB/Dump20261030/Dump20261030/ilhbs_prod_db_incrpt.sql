-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `incrpt`
--

DROP TABLE IF EXISTS `incrpt`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `incrpt` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `logrpt` timestamp NULL DEFAULT NULL COMMENT 'report date time',
  `loginc` timestamp NULL DEFAULT NULL COMMENT 'incident Date time',
  `shftic` bigint unsigned NOT NULL COMMENT 'Shift Incharge',
  `screnr` bigint unsigned NOT NULL COMMENT 'Screener',
  `termnl` bigint unsigned NOT NULL COMMENT 'Incident Report Terminal',
  `lcntab` bigint unsigned NOT NULL COMMENT 'Incident Report Terminal Location',
  `inctyp` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Incident Type',
  `others` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Other Equipment Type',
  `status` tinyint NOT NULL DEFAULT '0',
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Remark',
  `isclsd` tinyint NOT NULL DEFAULT '0' COMMENT 'Is Incident Closed',
  `clsdby` bigint unsigned DEFAULT NULL,
  `clsdat` timestamp NULL DEFAULT NULL COMMENT 'Closed At',
  `isvrfy` tinyint NOT NULL DEFAULT '0' COMMENT 'Is Incident Verified',
  `vrfyby` bigint unsigned DEFAULT NULL,
  `vrfyat` timestamp NULL DEFAULT NULL COMMENT 'Verified At',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `paxnme` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Passenger Name',
  `itmfnd` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Item Found',
  `flgtno` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Flight Number',
  `sector` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Sector',
  `bestim` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'STD/ETD',
  `bagtag` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Bag Tag Number',
  `sequno` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Sequence Number',
  `citizn` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Citizenship',
  `pasprt` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Passport No',
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `incrpt_termnl_foreign` (`termnl`),
  KEY `incrpt_lcntab_foreign` (`lcntab`),
  KEY `incrpt_shftic_foreign` (`shftic`),
  KEY `incrpt_screnr_foreign` (`screnr`),
  KEY `incrpt_cretby_foreign` (`cretby`),
  KEY `incrpt_mdfyby_foreign` (`mdfyby`),
  KEY `incrpt_clsdby_foreign` (`clsdby`),
  KEY `incrpt_vrfyby_foreign` (`vrfyby`),
  CONSTRAINT `incrpt_clsdby_foreign` FOREIGN KEY (`clsdby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `incrpt_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `incrpt_lcntab_foreign` FOREIGN KEY (`lcntab`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `incrpt_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `incrpt_screnr_foreign` FOREIGN KEY (`screnr`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `incrpt_shftic_foreign` FOREIGN KEY (`shftic`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `incrpt_termnl_foreign` FOREIGN KEY (`termnl`) REFERENCES `termnl` (`uniqid`),
  CONSTRAINT `incrpt_vrfyby_foreign` FOREIGN KEY (`vrfyby`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=743 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:39
