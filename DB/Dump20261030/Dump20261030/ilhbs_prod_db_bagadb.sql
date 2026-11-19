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
-- Table structure for table `bagadb`
--

DROP TABLE IF EXISTS `bagadb`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bagadb` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `bagtag` bigint unsigned NOT NULL COMMENT 'bagtag',
  `termnl` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'terminal',
  `flttyp` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'flightType',
  `bsttim` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'flightBestTime',
  `offblk` timestamp NULL DEFAULT NULL COMMENT 'flightOffBlockTime',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `onblki` timestamp NULL DEFAULT NULL COMMENT 'on block IST',
  `onblku` timestamp NULL DEFAULT NULL COMMENT 'on block UTC',
  `ofblki` timestamp NULL DEFAULT NULL COMMENT 'off block IST',
  `ofblku` timestamp NULL DEFAULT NULL COMMENT 'off block UTC',
  `tkeofi` timestamp NULL DEFAULT NULL COMMENT 'Take off IST',
  `tkeofu` timestamp NULL DEFAULT NULL COMMENT 'Take off UTC',
  `stdist` timestamp NULL DEFAULT NULL COMMENT 'flightDepartureIST',
  `stdutc` timestamp NULL DEFAULT NULL COMMENT 'flightDepartureUTC',
  `etdist` timestamp NULL DEFAULT NULL COMMENT 'estimatedFlightDepartureIST',
  `etdutc` timestamp NULL DEFAULT NULL COMMENT 'estimatedFlightDepartureUTC',
  `bstist` timestamp NULL DEFAULT NULL COMMENT 'flightBestTimeIST',
  `bstutc` timestamp NULL DEFAULT NULL COMMENT 'flightBestTimeUTC',
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `bagadb_cretby_foreign` (`cretby`),
  KEY `bagadb_mdfyby_foreign` (`mdfyby`),
  KEY `bagadb_bagtag_foreign_idx` (`bagtag`),
  CONSTRAINT `bagadb_bagtag_foreign` FOREIGN KEY (`bagtag`) REFERENCES `bagage` (`uniqid`),
  CONSTRAINT `bagadb_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `bagadb_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=3284321 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:55
