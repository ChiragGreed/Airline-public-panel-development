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
-- Table structure for table `drlrpt`
--

DROP TABLE IF EXISTS `drlrpt`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `drlrpt` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `logdte` date NOT NULL COMMENT 'Drill Report Date',
  `logtme` time NOT NULL COMMENT 'Drill Report Time',
  `termnl` bigint unsigned NOT NULL COMMENT 'Drill Report Terminal',
  `lcntab` bigint unsigned NOT NULL COMMENT 'Drill Report Terminal Location',
  `shftic` bigint unsigned NOT NULL COMMENT 'Shift Incharge',
  `screnr` bigint unsigned NOT NULL COMMENT 'Screener',
  `descpr` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Description',
  `result` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `isvrfy` tinyint NOT NULL DEFAULT '0' COMMENT 'Is Verified',
  `vrfyby` bigint unsigned DEFAULT NULL COMMENT 'Verified By',
  `vrfyat` timestamp NULL DEFAULT NULL COMMENT 'Verified At',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `drlrpt_termnl_foreign` (`termnl`),
  KEY `drlrpt_lcntab_foreign` (`lcntab`),
  KEY `drlrpt_shftic_foreign` (`shftic`),
  KEY `drlrpt_screnr_foreign` (`screnr`),
  KEY `drlrpt_cretby_foreign` (`cretby`),
  KEY `drlrpt_mdfyby_foreign` (`mdfyby`),
  KEY `drlrpt_vrfyby_foreign` (`vrfyby`),
  CONSTRAINT `drlrpt_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `drlrpt_lcntab_foreign` FOREIGN KEY (`lcntab`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `drlrpt_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `drlrpt_screnr_foreign` FOREIGN KEY (`screnr`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `drlrpt_shftic_foreign` FOREIGN KEY (`shftic`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `drlrpt_termnl_foreign` FOREIGN KEY (`termnl`) REFERENCES `termnl` (`uniqid`),
  CONSTRAINT `drlrpt_vrfyby_foreign` FOREIGN KEY (`vrfyby`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=357 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:10
